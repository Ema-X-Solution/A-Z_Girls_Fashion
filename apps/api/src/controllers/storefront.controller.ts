import type { RequestHandler } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db, assert, json, transaction } from "../lib/db.js";
import { route } from "../utils/http.js";
import { storeWarehouseIds } from "./store-settings.controller.js";

// Public read/write surface for the online storefront. No session: every query is
// limited to products the owner marked visible, priced on the server, and counted
// only against the warehouses picked in the store settings.

const visible = {
  storeVisible: true,
  storeSlug: { not: null },
  status: "ACTIVE",
} satisfies Prisma.ProductWhereInput;

const slug = z.string().trim().min(1).max(100);

// Sizes and colours live in the variant options JSON; accept both English and Arabic keys.
const option = (options: any, ...keys: string[]) => {
  for (const key of keys) {
    const value = options?.[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
};
const size = (options: any) => option(options, "size", "Size", "المقاس", "مقاس");
const color = (options: any) => option(options, "color", "Color", "اللون", "لون");

const title = (p: any) => p.storeTitleAr || p.nameAr || p.storeTitleEn || p.nameEn || "";
const price = (p: any) =>
  p.storePrice != null
    ? Number(p.storePrice)
    : Math.min(...(p.variants ?? []).map((v: any) => Number(v.price)));

async function available(variantIds: string[]) {
  const ids = [...new Set(variantIds)];
  const out = new Map<string, number>();
  if (!ids.length) return out;
  const locations = await storeWarehouseIds(db);
  if (!locations.length) return out;
  const rows = await db.stockBalance.groupBy({
    by: ["variantId"],
    where: { variantId: { in: ids }, locationId: { in: locations } },
    _sum: { quantity: true },
  });
  for (const row of rows) out.set(row.variantId, row._sum.quantity ?? 0);
  return out;
}

export const handleGetStorefrontStore: RequestHandler = route(async (_req, res) => {
  const [settings, zones] = await Promise.all([
    db.storeSettings.findUnique({ where: { id: "default" } }),
    db.shippingZone.findMany({ orderBy: { governorate: "asc" } }),
  ]);
  res.json({
    data: {
      name: settings?.storeName ?? "",
      supportPhone: settings?.supportPhone ?? "",
      supportEmail: settings?.supportEmail ?? "",
      onlinePayment: !!settings?.onlinePaymentEnabled,
      cashOnDelivery: !!settings?.cashOnDeliveryEnabled,
      shipping: zones.map((zone: any) => ({
        governorate: zone.governorate,
        fee: Number(zone.fee),
        freeOver: zone.freeOver == null ? null : Number(zone.freeOver),
      })),
    },
  });
});

export const handleGetStorefrontCategories: RequestHandler = route(async (_req, res) => {
  const rows = await db.category.findMany({
    where: { archivedAt: null, products: { some: visible } },
    select: {
      id: true,
      name: true,
      parentId: true,
      _count: { select: { products: { where: visible } } },
    },
    orderBy: { name: "asc" },
  });
  res.json({
    data: rows.map((row: any) => ({
      id: row.id,
      name: row.name,
      parentId: row.parentId,
      products: row._count.products,
    })),
  });
});

const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().uuid().optional(),
  sort: z.enum(["newest", "price_asc", "price_desc"]).default("newest"),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(60).default(24),
});

const card = {
  id: true,
  storeSlug: true,
  nameAr: true,
  nameEn: true,
  storeTitleAr: true,
  storeTitleEn: true,
  storePrice: true,
  compareAtPrice: true,
  imageUrl: true,
  createdAt: true,
  category: { select: { id: true, name: true } },
  storeImages: {
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { url: true, color: true },
  },
  variants: { where: { active: true }, select: { id: true, price: true, options: true } },
} satisfies Prisma.ProductSelect;

export const handleGetStorefrontProducts: RequestHandler = route(async (req, res) => {
  const query = listQuery.parse(req.query);
  const where: Prisma.ProductWhereInput = {
    ...visible,
    ...(query.category ? { categoryId: query.category } : {}),
    ...(query.q
      ? {
          OR: [
            { nameAr: { contains: query.q, mode: "insensitive" } },
            { nameEn: { contains: query.q, mode: "insensitive" } },
            { storeTitleAr: { contains: query.q, mode: "insensitive" } },
            { storeTitleEn: { contains: query.q, mode: "insensitive" } },
            { sku: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [total, rows] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({
      where,
      select: card,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ]);
  const stock = await available(rows.flatMap((p: any) => p.variants.map((v: any) => v.id)));
  const items = rows.map((p: any) => {
    const sizes = new Set<string>();
    const colors = new Set<string>();
    let inStock = false;
    for (const v of p.variants) {
      if ((stock.get(v.id) ?? 0) > 0) {
        inStock = true;
        const s = size(v.options);
        const c = color(v.options);
        if (s) sizes.add(s);
        if (c) colors.add(c);
      }
    }
    return {
      id: p.id,
      slug: p.storeSlug,
      title: title(p),
      category: p.category,
      price: price(p),
      compareAtPrice: p.compareAtPrice == null ? null : Number(p.compareAtPrice),
      image: p.storeImages[0]?.url ?? p.imageUrl ?? null,
      inStock,
      sizes: [...sizes],
      colors: [...colors],
    };
  });
  if (query.sort !== "newest")
    items.sort((a, b) => (query.sort === "price_asc" ? a.price - b.price : b.price - a.price));
  res.json({ data: items, total, page: query.page, pageSize: query.pageSize });
});

export const handleGetStorefrontProduct: RequestHandler = route(async (req, res) => {
  const wanted = slug.parse(req.params.slug);
  const product = await db.product.findFirst({
    where: { ...visible, storeSlug: wanted },
    select: {
      ...card,
      description: true,
      storeDescAr: true,
      storeDescEn: true,
      sku: true,
      weightGrams: true,
    },
  });
  assert(product, "PRODUCT_NOT_FOUND", "المنتج غير موجود.", 404);
  const stock = await available((product as any).variants.map((v: any) => v.id));
  const variants = (product as any).variants.map((v: any) => ({
    id: v.id,
    size: size(v.options),
    color: color(v.options),
    options: v.options ?? {},
    price: Number((product as any).storePrice ?? v.price),
    available: stock.get(v.id) ?? 0,
  }));
  res.json({
    data: {
      id: (product as any).id,
      slug: (product as any).storeSlug,
      title: title(product),
      description: (product as any).storeDescAr || (product as any).description || "",
      category: (product as any).category,
      price: price(product),
      compareAtPrice: (product as any).compareAtPrice == null ? null : Number((product as any).compareAtPrice),
      images: ((product as any).storeImages ?? []).map((image: any) => ({ url: image.url, color: image.color })),
      weightGrams: (product as any).weightGrams ?? null,
      inStock: variants.some((v: any) => v.available > 0),
      variants,
    },
  });
});

const phone = z
  .string()
  .trim()
  .transform((value) => value.replace(/[^\d+]/g, "").replace(/^\+?20/, "0").replace(/^0020/, "0"))
  .refine((value) => /^01\d{9}$/.test(value), "رقم الهاتف غير صحيح.");

const orderSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  customerPhone: phone,
  governorate: z.string().trim().min(2).max(60),
  address: z.string().trim().min(5).max(300),
  notes: z.string().trim().max(500).optional().default(""),
  paymentMethod: z.enum(["PAYMOB", "COD"]),
  items: z
    .array(z.object({ variantId: z.string().uuid(), quantity: z.coerce.number().int().min(1).max(10) }))
    .min(1)
    .max(20),
});

export const handlePostStorefrontOrder: RequestHandler = route(async (req, res) => {
  const body = orderSchema.parse(req.body);
  const lines = new Map<string, number>();
  for (const item of body.items) lines.set(item.variantId, (lines.get(item.variantId) ?? 0) + item.quantity);

  const created = await transaction(async (tx) => {
    const settings = await tx.storeSettings.findUnique({ where: { id: "default" } });
    const online = !!settings?.onlinePaymentEnabled;
    const cod = !!settings?.cashOnDeliveryEnabled;
    assert(
      body.paymentMethod === "PAYMOB" ? online : cod,
      "PAYMENT_METHOD_UNAVAILABLE",
      body.paymentMethod === "PAYMOB" ? "الدفع الإلكتروني غير متاح حاليًا." : "الدفع عند الاستلام غير متاح حاليًا.",
      400,
    );

    const zone = await tx.shippingZone.findFirst({ where: { governorate: body.governorate } });
    assert(zone, "SHIPPING_UNAVAILABLE", "الشحن غير متاح للمحافظة المختارة.", 400);

    const variants = await tx.productVariant.findMany({
      where: { id: { in: [...lines.keys()] }, active: true, product: visible },
      select: {
        id: true,
        price: true,
        options: true,
        sku: true,
        product: { select: { nameAr: true, storeTitleAr: true, storePrice: true } },
      },
    });
    assert(variants.length === lines.size, "PRODUCT_UNAVAILABLE", "أحد المنتجات لم يعد متاحًا، راجع السلة.", 400);

    const locations = await storeWarehouseIds(tx);
    const stock = new Map<string, number>();
    if (locations.length) {
      const balances = await tx.stockBalance.groupBy({
        by: ["variantId"],
        where: { variantId: { in: [...lines.keys()] }, locationId: { in: locations } },
        _sum: { quantity: true },
      });
      for (const row of balances) stock.set(row.variantId, row._sum.quantity ?? 0);
    }

    const items = variants.map((variant: any) => {
      const quantity = lines.get(variant.id) as number;
      const name = variant.product.storeTitleAr || variant.product.nameAr;
      assert(
        (stock.get(variant.id) ?? 0) >= quantity,
        "OUT_OF_STOCK",
        `الكمية المتاحة من «${name}» أقل من المطلوب.`,
        409,
      );
      const unitPrice = Number(variant.product.storePrice ?? variant.price);
      return {
        variantId: variant.id,
        name,
        sku: variant.sku ?? "",
        size: size(variant.options),
        color: color(variant.options),
        quantity,
        unitPrice,
        total: unitPrice * quantity,
      };
    });

    const subtotal = items.reduce((sum, item) => sum + item.total, 0);
    const freeOver = zone.freeOver == null ? null : Number(zone.freeOver);
    const shipping = freeOver != null && subtotal >= freeOver ? 0 : Number(zone.fee);
    const order = await tx.storeOrder.create({
      data: {
        customerName: body.customerName,
        customerPhone: body.customerPhone,
        governorate: body.governorate,
        address: body.address,
        notes: body.notes,
        subtotal,
        shipping,
        discount: 0,
        total: subtotal + shipping,
        paymentMethod: body.paymentMethod,
        items: { create: items },
      },
      select: { id: true, number: true, status: true, subtotal: true, shipping: true, total: true, paymentMethod: true },
    });
    return order;
  });

  res.status(201).json({ data: json(created) });
});
