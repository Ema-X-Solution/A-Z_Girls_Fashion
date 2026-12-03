import { listResult } from "../utils/pagination.js";
import type { RequestHandler } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { id, money } from "@az/shared";
import { db, assert, audit, json, transaction } from "../lib/db.js";
import { actor } from "../middleware/auth.js";
import { once, stock } from "../services/operations.js";
import { postStockDocument } from "../routes/stock-documents.js";
import { route, uuid, page, hasCosts } from "../utils/http.js";
import { stockCountSheetPdf } from "../utils/stock-count-pdf.js";

// What a counter needs to recognise an item: name, size/color, and who
// supplied it (manual vendor code, auto SUP code, supplier name).
const countVariantSelect = {
  sku: true,
  options: true,
  product: {
    select: {
      nameAr: true,
      supplierCode: true,
      primarySupplier: { select: { name: true, code: true } },
    },
  },
} satisfies Prisma.ProductVariantSelect;

export const handleGetInventory: RequestHandler = route(async (req, res) => {
    const locationId =
      typeof req.query.locationId === "string" && req.query.locationId
        ? uuid(req.query.locationId)
        : undefined;
    const q = typeof req.query.q === "string" ? req.query.q.trim() : undefined;
    const where: Prisma.StockBalanceWhereInput = {
      ...(locationId ? { locationId } : {}),
      ...(q
        ? {
            OR: [
              { variant: { product: { nameAr: { contains: q, mode: "insensitive" } } } },
              { variant: { sku: { contains: q, mode: "insensitive" } } },
              { variant: { barcode: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    };
    let lowKeys: {variantId:string;locationId:string}[]|undefined,lowTotal:number|undefined;
    if(req.query.low==="1"){
      const {skip,take}=page(req.query);
      const filter=Prisma.sql`b.quantity <= v."minStock" ${locationId?Prisma.sql`AND b."locationId"=${locationId}::uuid`:Prisma.empty} ${q?Prisma.sql`AND (p."nameAr" ILIKE ${`%${q}%`} OR v.sku ILIKE ${`%${q}%`} OR v.barcode ILIKE ${`%${q}%`})`:Prisma.empty}`;
      const [keys,counts]=await db.$transaction([db.$queryRaw<{variantId:string;locationId:string}[]>(Prisma.sql`SELECT b."variantId",b."locationId" FROM "StockBalance" b JOIN "ProductVariant" v ON v.id=b."variantId" JOIN "Product" p ON p.id=v."productId" WHERE ${filter} ORDER BY b."variantId",b."locationId" LIMIT ${take} OFFSET ${skip}`),db.$queryRaw<{total:bigint}[]>(Prisma.sql`SELECT count(*) as total FROM "StockBalance" b JOIN "ProductVariant" v ON v.id=b."variantId" JOIN "Product" p ON p.id=v."productId" WHERE ${filter}`)]);
      lowKeys=keys;lowTotal=Number(counts[0]?.total??0);
    }
    const [data, total] = await Promise.all([
      db.stockBalance.findMany({
        where:lowKeys?{OR:lowKeys.length?lowKeys:[{variantId:"00000000-0000-0000-0000-000000000000"}]}:where,
        include: {
          variant: {
            include: {
              product: { select: { id: true, nameAr: true, sku: true } },
            },
          },
          location: { include: { branch: { select: { name: true } } } },
        },
        orderBy: [{ variantId: "asc" }, { locationId: "asc" }],
        ...(lowKeys?{}:page(req.query)),
      }),
      lowTotal===undefined?db.stockBalance.count({ where }):Promise.resolve(lowTotal),
    ]);
    res.json(listResult(req.query, data.map((b) => {
        const out = json(b);
        if (!hasCosts(req)) {
          delete out.averageCost;
          delete out.variant.cost;
        }
        return out;
      }), total));
  });

export const handleGetInventoryMovements: RequestHandler = route(async (req, res) => {
    const [data,total] = await Promise.all([db.stockMovement.findMany({
      include: {
        variant: {
          select: {
            barcode: true,
            sku: true,
            product: { select: { nameAr: true } },
          },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...page(req.query),
    }), db.stockMovement.count()]);
    res.json(listResult(req.query, data.map((m) => {
        const out = json(m);
        if (!hasCosts(req)) delete out.unitCost;
        return out;
      }), total));
  });

export const handlePostInventoryAdjustments: RequestHandler = route(async (req, res) => {
    const input = z
      .object({
        variantId: id,
        locationId: id,
        quantity: z
          .number()
          .int()
          .min(-100000)
          .max(100000)
          .refine((v) => v !== 0),
        reason: z.string().min(3).max(1000),
        cost: money.optional(),
      })
      .parse(req.body);
    res.json({
      data: await once(
        actor(req),
        req.get("Idempotency-Key"),
        "adjust",
        input,
        async (tx) => {
          const document = await postStockDocument(tx, actor(req), {
            type: "ADJUSTMENT",
            sourceId: input.locationId,
            reason: input.reason,
            items: [
              {
                variantId: input.variantId,
                quantity: input.quantity,
                ...(input.cost ? { cost: input.cost } : {}),
              },
            ],
          });
          return { reference: document.id };
        },
      ),
    });
  });

export const handleGetInventoryStockCounts: RequestHandler = route(async (req,res)=>{
 const [data,total]=await Promise.all([db.stockCount.findMany({include:{items:{include:{variant:{select:countVariantSelect}}}},orderBy:[{cutoff:"desc"},{id:"desc"}],...page(req.query)}),db.stockCount.count()]);
 res.json(listResult(req.query,data,total));
});

export const handlePostInventoryStockCounts: RequestHandler = route(async (req, res) => {
    const { locationId, mode } = z
      .object({
        locationId: id,
        mode: z.enum(["CUTOFF", "CONTINUOUS"]).default("CUTOFF"),
      })
      .parse(req.body);
    res.status(201).json({
      data: await transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "StockLocation" WHERE id=${locationId}::uuid FOR UPDATE`;
        const openCounts = await tx.stockCount.findMany({
          where: { locationId, status: "OPEN" },
          select: { mode: true },
        });
        assert(
          !openCounts.some((c) => c.mode === "CONTINUOUS") &&
            (mode !== "CONTINUOUS" || openCounts.length === 0),
          "COUNT_OPEN",
          "أغلق جلسات الجرد المفتوحة في المخزن قبل الجرد المستمر",
        );
        const balances = await tx.stockBalance.findMany({
          where: { locationId },
        });
        const count = await tx.stockCount.create({
          data: {
            locationId,
            mode,
            createdBy: actor(req).id,
            items: {
              create: balances.map((b) => ({
                variantId: b.variantId,
                expected: b.quantity,
              })),
            },
          },
        });
        await audit(tx, actor(req).id, "COUNT_OPEN", count.id);
        return count;
      }),
    });
  });

export const handlePatchInventoryStockCountsById: RequestHandler = route(async (req, res) => {
    const countId = uuid(req.params.id),
      input = z
        .object({
          items: z.array(
            z.object({ variantId: id, actual: z.number().int().nonnegative() }),
          ),
        })
        .parse(req.body);
    await transaction(async (tx) => {
      const count = await tx.stockCount.findUniqueOrThrow({
        where: { id: countId },
      });
      assert(count.status === "OPEN", "COUNT_CLOSED", "Count already approved");
      for (const item of [...input.items].sort((a, b) =>
        a.variantId.localeCompare(b.variantId),
      )) {
        let expected: number | undefined;
        if (count.mode === "CONTINUOUS") {
          await tx.$queryRaw`SELECT quantity FROM "StockBalance" WHERE "variantId"=${item.variantId}::uuid AND "locationId"=${count.locationId}::uuid FOR UPDATE`;
          expected = (
            await tx.stockBalance.findUniqueOrThrow({
              where: {
                variantId_locationId: {
                  variantId: item.variantId,
                  locationId: count.locationId,
                },
              },
            })
          ).quantity;
        }
        await tx.stockCountItem.update({
          where: { countId_variantId: { countId, variantId: item.variantId } },
          data: {
            actual: item.actual,
            countedAt: new Date(),
            ...(expected !== undefined ? { expected } : {}),
          },
        });
      }
    });
    res.json({ data: { ok: true } });
  });

export const handlePostInventoryStockCountsByIdApprove: RequestHandler = route(async (req, res) => {
    const countId = uuid(req.params.id);
    await transaction(async (tx) => {
      const count = await tx.stockCount.findUniqueOrThrow({
        where: { id: countId },
        include: { items: true },
      });
      assert(
        count.status === "OPEN" && count.items.every((i) => i.actual !== null),
        "COUNT_INVALID",
        "Count closed or incomplete",
      );
      const movements = await tx.stockMovement.count({
        where: {
          locationId: count.locationId,
          createdAt: { gte: count.cutoff },
        },
      });
      assert(
        movements === 0 || count.mode === "CONTINUOUS",
        "COUNT_MOVED",
        "Stock moved after cutoff; recount using a new session",
      );
      for (const item of count.items.sort((a, b) =>
        a.variantId.localeCompare(b.variantId),
      )) {
        const diff = item.actual! - item.expected;
        if (count.mode === "CONTINUOUS")
          assert(item.countedAt, "COUNT_INVALID", "أدخل كمية حديثة لكل صنف");
        if (diff)
          await stock(tx, actor(req), {
            variantId: item.variantId,
            locationId: count.locationId,
            quantity: diff,
            type: "COUNT",
            reference: countId,
            reason: "Approved physical count",
          });
      }
      await tx.stockCount.update({
        where: { id: countId },
        data: {
          status: "APPROVED",
          approvedAt: new Date(),
          approvedBy: actor(req).id,
        },
      });
      await audit(tx, actor(req).id, "COUNT_APPROVE", countId);
    });
    res.json({ data: { ok: true } });
  });

export const handleGetInventoryStockCountPdf: RequestHandler = route(async (req, res) => {
  const countId = uuid(req.params.id);
  const count = await db.stockCount.findUniqueOrThrow({
    where: { id: countId },
    include: {
      location: { select: { name: true } },
      items: { include: { variant: { select: countVariantSelect } } },
    },
  });
  const rows = count.items
    .map((i) => {
      const opts = Object.values((i.variant.options ?? {}) as Record<string, unknown>)
        .map(String)
        .filter(Boolean)
        .join(" / ");
      const sup = i.variant.product.primarySupplier;
      return {
        name: i.variant.product.nameAr,
        options: opts,
        supplierCode: i.variant.product.supplierCode ?? "",
        supplierAutoCode: sup?.code ?? "",
        supplierName: sup?.name ?? "",
        expected: i.expected,
      };
    })
    .sort(
      (a, b) =>
        Number(!a.supplierName) - Number(!b.supplierName) ||
        a.supplierName.localeCompare(b.supplierName, "ar") ||
        a.name.localeCompare(b.name, "ar") ||
        a.options.localeCompare(b.options, "ar"),
    );
  await stockCountSheetPdf(res, {
    id: count.id,
    location: count.location.name,
    cutoff: count.cutoff,
    modeLabel:
      count.mode === "CONTINUOUS" ? "جرد مستمر" : "لقطة ثابتة مع إيقاف الحركة",
    rows,
  });
});
