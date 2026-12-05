import type { RequestHandler } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { id, money } from "@az/shared";
import { db, assert, audit, json, transaction, type Tx } from "../lib/db.js";
import { actor } from "../middleware/auth.js";
import { route, uuid } from "../utils/http.js";
import { pagination, paginated } from "../utils/pagination.js";
import { slugCandidates } from "../utils/slug.js";
import { productImageAsset } from "./product-images.controller.js";

const MAX_IMAGES = 12;

const blankToNull = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((v) => (v === "" ? null : v), schema.nullable().optional());

const dimension = blankToNull(
  z.coerce.number().positive().max(100000).transform((n) => n.toFixed(2)),
);

export const storeProductSchema = z.object({
  storeVisible: z.boolean().optional(),
  storeSlug: blankToNull(
    z.string().trim().min(1).max(100).regex(/^[\p{L}\p{N}][\p{L}\p{N}-]*$/u, "الرابط يقبل حروفًا وأرقامًا وشرطة فقط."),
  ),
  storeTitleAr: blankToNull(z.string().trim().max(200)),
  storeTitleEn: blankToNull(z.string().trim().max(200)),
  storeDescAr: blankToNull(z.string().max(5000)),
  storeDescEn: blankToNull(z.string().max(5000)),
  storePrice: blankToNull(money),
  compareAtPrice: blankToNull(money),
  weightGrams: blankToNull(z.coerce.number().int().positive().max(1000000)),
  lengthCm: dimension,
  widthCm: dimension,
  heightCm: dimension,
});

async function uniqueSlug(tx: Tx, productId: string, name: string, sku: string) {
  for (const candidate of slugCandidates(name, sku)) {
    const taken = await tx.product.findFirst({
      where: { storeSlug: candidate, NOT: { id: productId } },
      select: { id: true },
    });
    if (!taken) return candidate;
  }
  return `${slugCandidates(name, sku)[0]}-${Date.now().toString(36)}`;
}

const productInclude = {
  category: { select: { id: true, name: true } },
  storeImages: { orderBy: [{ position: "asc" }, { createdAt: "asc" }] },
  variants: {
    where: { active: true },
    select: { id: true, price: true, options: true },
  },
} satisfies Prisma.ProductInclude;

function shape(p: any) {
  const out = json(p);
  const prices = (out.variants ?? []).map((v: any) => Number(v.price));
  out.posPriceMin = prices.length ? Math.min(...prices) : null;
  out.posPriceMax = prices.length ? Math.max(...prices) : null;
  out.variantCount = (out.variants ?? []).length;
  delete out.variants;
  return out;
}

export const handleGetStoreProducts: RequestHandler = route(async (req, res) => {
  const q = z.string().trim().max(100).optional().parse(req.query.q);
  const visible = z.enum(["1", "0"]).optional().parse(req.query.visible);
  const where: Prisma.ProductWhereInput = {
    status: { not: "ARCHIVED" },
    ...(visible ? { storeVisible: visible === "1" } : {}),
    ...(q
      ? {
          OR: [
            { nameAr: { contains: q, mode: "insensitive" } },
            { nameEn: { contains: q, mode: "insensitive" } },
            { sku: { contains: q, mode: "insensitive" } },
            { storeSlug: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const current = pagination(req.query);
  const [rows, total] = await db.$transaction([
    db.product.findMany({
      where,
      include: productInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: current.skip,
      take: current.take,
    }),
    db.product.count({ where }),
  ]);
  res.json(paginated(rows.map(shape), total, current));
});

export const handleGetStoreProduct: RequestHandler = route(async (req, res) => {
  const p = await db.product.findUnique({
    where: { id: uuid(req.params.id) },
    include: productInclude,
  });
  assert(p, "NOT_FOUND", "المنتج غير موجود.", 404);
  res.json({ data: shape(p) });
});

export const handlePatchStoreProduct: RequestHandler = route(async (req, res) => {
  const input = storeProductSchema.parse(req.body);
  const productId = uuid(req.params.id);
  const data = await transaction(async (tx) => {
    const product = await tx.product.findUnique({ where: { id: productId } });
    assert(product && product.status !== "ARCHIVED", "NOT_FOUND", "المنتج غير موجود.", 404);
    const patch: Prisma.ProductUpdateInput = { ...input } as any;
    const visible = input.storeVisible ?? product.storeVisible;
    const slugCleared = input.storeSlug === null;
    const slugGiven = typeof input.storeSlug === "string";
    if (slugGiven) {
      const dup = await tx.product.findFirst({
        where: { storeSlug: input.storeSlug!, NOT: { id: productId } },
        select: { id: true },
      });
      assert(!dup, "SLUG_EXISTS", "هذا الرابط مستخدم لمنتج آخر.", 409);
    }
    if (!slugGiven && (slugCleared || !product.storeSlug)) {
      // Empty slug: build one from the product name.
      patch.storeSlug = await uniqueSlug(
        tx,
        productId,
        input.storeTitleEn ?? product.storeTitleEn ?? product.nameEn ?? product.nameAr,
        product.sku,
      );
    }
    if (visible) {
      const images = await tx.productImage.count({ where: { productId } });
      assert(
        images > 0,
        "STORE_NEEDS_IMAGE",
        "أضف صورة واحدة على الأقل قبل إظهار المنتج في المتجر.",
        400,
      );
    }
    const updated = await tx.product.update({
      where: { id: productId },
      data: patch,
      include: productInclude,
    });
    await audit(tx, actor(req).id, "STORE_PRODUCT_UPDATE", productId, json(input));
    return updated;
  });
  res.json({ data: shape(data) });
});

export const handleBulkStoreVisibility: RequestHandler = route(async (req, res) => {
  const { ids, visible } = z
    .object({ ids: z.array(id).min(1).max(500), visible: z.boolean() })
    .parse(req.body);
  const result = await transaction(async (tx) => {
    const products = await tx.product.findMany({
      where: { id: { in: ids }, status: { not: "ARCHIVED" } },
      include: { _count: { select: { storeImages: true } } },
    });
    const updated: string[] = [];
    const skipped: { id: string; reason: string }[] = [];
    for (const p of products) {
      if (visible && p._count.storeImages === 0) {
        skipped.push({ id: p.id, reason: "NO_IMAGE" });
        continue;
      }
      await tx.product.update({
        where: { id: p.id },
        data: {
          storeVisible: visible,
          ...(visible && !p.storeSlug
            ? { storeSlug: await uniqueSlug(tx, p.id, p.storeTitleEn ?? p.nameEn ?? p.nameAr, p.sku) }
            : {}),
        },
      });
      updated.push(p.id);
    }
    const known = new Set(products.map((p) => p.id));
    for (const missing of ids.filter((i) => !known.has(i)))
      skipped.push({ id: missing, reason: "NOT_FOUND" });
    await audit(tx, actor(req).id, "STORE_BULK_VISIBILITY", "bulk", {
      visible,
      updated: updated.length,
      skipped: skipped.length,
    });
    return { updated: updated.length, skipped };
  });
  res.json({ data: result });
});

export const handlePostStoreProductImage: RequestHandler = route(async (req, res) => {
  const productId = uuid(req.params.id);
  const { dataUrl, color } = z
    .object({
      dataUrl: z.string().max(200000),
      color: z.string().trim().max(50).default(""),
    })
    .parse(req.body);
  const asset = productImageAsset(dataUrl, actor(req).id);
  const image = await transaction(async (tx) => {
    const product = await tx.product.findUnique({ where: { id: productId } });
    assert(product && product.status !== "ARCHIVED", "NOT_FOUND", "المنتج غير موجود.", 404);
    const count = await tx.productImage.count({ where: { productId } });
    assert(count < MAX_IMAGES, "TOO_MANY_IMAGES", `الحد الأقصى ${MAX_IMAGES} صورة لكل منتج.`, 400);
    await tx.brandAsset.createMany({ data: [asset], skipDuplicates: true });
    const last = await tx.productImage.findFirst({
      where: { productId },
      orderBy: { position: "desc" },
    });
    const created = await tx.productImage.create({
      data: {
        productId,
        url: `/api/brand-assets/${asset.id}`,
        position: (last?.position ?? -1) + 1,
        color,
      },
    });
    await audit(tx, actor(req).id, "STORE_PRODUCT_IMAGE_ADD", productId, { imageId: created.id });
    return created;
  });
  res.status(201).json({ data: json(image) });
});

export const handleDeleteStoreProductImage: RequestHandler = route(async (req, res) => {
  const productId = uuid(req.params.id);
  const imageId = uuid(req.params.imageId);
  await transaction(async (tx) => {
    const image = await tx.productImage.findFirst({ where: { id: imageId, productId } });
    assert(image, "NOT_FOUND", "الصورة غير موجودة.", 404);
    const product = await tx.product.findUniqueOrThrow({ where: { id: productId } });
    const remaining = await tx.productImage.count({ where: { productId, NOT: { id: imageId } } });
    assert(
      !(product.storeVisible && remaining === 0),
      "STORE_NEEDS_IMAGE",
      "المنتج ظاهر في المتجر، أخفِه أولًا أو أضف صورة بديلة.",
      409,
    );
    await tx.productImage.delete({ where: { id: imageId } });
    await audit(tx, actor(req).id, "STORE_PRODUCT_IMAGE_REMOVE", productId, { imageId });
  });
  res.json({ data: { ok: true } });
});

export const handlePutStoreProductImageOrder: RequestHandler = route(async (req, res) => {
  const productId = uuid(req.params.id);
  const { ids } = z.object({ ids: z.array(id).min(1).max(MAX_IMAGES) }).parse(req.body);
  const images = await transaction(async (tx) => {
    const existing = await tx.productImage.findMany({ where: { productId } });
    assert(
      existing.length === ids.length && existing.every((i) => ids.includes(i.id)),
      "IMAGE_SET_MISMATCH",
      "قائمة الصور غير مطابقة، حدّث الصفحة وحاول مرة أخرى.",
      409,
    );
    for (const [position, imageId] of ids.entries())
      await tx.productImage.update({ where: { id: imageId }, data: { position } });
    await audit(tx, actor(req).id, "STORE_PRODUCT_IMAGE_ORDER", productId, { ids });
    return tx.productImage.findMany({ where: { productId }, orderBy: { position: "asc" } });
  });
  res.json({ data: json(images) });
});

export const handlePatchStoreProductImage: RequestHandler = route(async (req, res) => {
  const productId = uuid(req.params.id);
  const imageId = uuid(req.params.imageId);
  const { color } = z.object({ color: z.string().trim().max(50) }).parse(req.body);
  const image = await db.productImage.findFirst({ where: { id: imageId, productId } });
  assert(image, "NOT_FOUND", "الصورة غير موجودة.", 404);
  res.json({ data: json(await db.productImage.update({ where: { id: imageId }, data: { color } })) });
});
