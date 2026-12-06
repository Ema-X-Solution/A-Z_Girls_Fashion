import { listResult } from "../utils/pagination.js";
import type { RequestHandler } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db, assert } from "../lib/db.js";
import { route, page, uuid } from "../utils/http.js";

// One grouped statement answers the whole tab for the chosen branch: what came
// in from each supplier in the period, what sold in the period, and what is on
// hand right now. The owner walks this sheet against the shelf, so "on hand" is
// the live stock balance (never received minus sold) and the variance column
// carries every supplier return or stocktake adjustment that explains a gap.
type FlowRow = {
  variantId: string;
  productId: string;
  productName: string;
  sku: string;
  options: Record<string, string>;
  supplierId: string;
  supplierName: string;
  received: number;
  sold: number;
  onHand: number;
  variance: number;
  total: bigint;
};

export const handleGetSupplierFlow: RequestHandler = route(async (req, res) => {
  const from = z.coerce.date().parse(req.query.from),
    to = z.coerce.date().parse(req.query.to),
    q = z.string().trim().max(100).default("").parse(req.query.q),
    locationId =
      typeof req.query.locationId === "string" && req.query.locationId
        ? uuid(req.query.locationId)
        : undefined;
  assert(
    from <= to && to.getTime() - from.getTime() <= 366 * 86400000,
    "DATE_RANGE",
    "اختار فترة لا تتجاوز 366 يومًا",
    400,
  );
  const { skip, take } = page(req.query);
  const search = q
      ? Prisma.sql`AND (p."nameAr" ILIKE ${`%${q}%`} OR v.sku ILIKE ${`%${q}%`} OR v.barcode ILIKE ${`%${q}%`} OR v.options::text ILIKE ${`%${q}%`})`
      : Prisma.empty,
    // A sale belongs to the branch, not to one shelf, so a chosen location
    // scopes sales through its branch while stock and receipts scope directly.
    receivedScope = locationId
      ? Prisma.sql`AND po."locationId" = ${locationId}::uuid`
      : Prisma.empty,
    soldScope = locationId
      ? Prisma.sql`AND s."branchId" = (SELECT "branchId" FROM "StockLocation" WHERE id = ${locationId}::uuid)`
      : Prisma.empty,
    stockScope = locationId
      ? Prisma.sql`WHERE b."locationId" = ${locationId}::uuid`
      : Prisma.empty;
  const rows = await db.$queryRaw<FlowRow[]>(Prisma.sql`
    WITH received AS (
      SELECT pi."variantId" AS variant_id,
             po."supplierId" AS supplier_id,
             SUM(ri.quantity)::int AS received
      FROM "PurchaseReceiptItem" ri
      JOIN "PurchaseReceipt" r ON r.id = ri."receiptId"
      JOIN "PurchaseOrder" po ON po.id = r."purchaseId"
      JOIN "PurchaseOrderItem" pi ON pi.id = ri."purchaseItemId"
      WHERE r."createdAt" >= ${from} AND r."createdAt" <= ${to} ${receivedScope}
      GROUP BY pi."variantId", po."supplierId"
    ), sold AS (
      SELECT si."variantId" AS variant_id, SUM(si.quantity)::int AS sold
      FROM "SaleItem" si
      JOIN "Sale" s ON s.id = si."saleId"
      WHERE s."createdAt" >= ${from} AND s."createdAt" <= ${to} ${soldScope}
      GROUP BY si."variantId"
    ), on_hand AS (
      SELECT b."variantId" AS variant_id, SUM(b.quantity)::int AS on_hand
      FROM "StockBalance" b ${stockScope}
      GROUP BY b."variantId"
    ), pairs AS (
      SELECT variant_id, supplier_id FROM received
      UNION
      SELECT sd.variant_id, p."primarySupplierId"
      FROM sold sd
      JOIN "ProductVariant" v ON v.id = sd.variant_id
      JOIN "Product" p ON p.id = v."productId"
      WHERE NOT EXISTS (SELECT 1 FROM received rc WHERE rc.variant_id = sd.variant_id)
    )
    SELECT v.id AS "variantId",
           p.id AS "productId",
           p."nameAr" AS "productName",
           v.sku,
           v.options,
           COALESCE(sup.id::text, '') AS "supplierId",
           COALESCE(sup.name, 'بدون مورد') AS "supplierName",
           COALESCE(rc.received, 0) AS received,
           COALESCE(sd.sold, 0) AS sold,
           COALESCE(oh.on_hand, 0) AS "onHand",
           COALESCE(rc.received, 0) - COALESCE(sd.sold, 0) - COALESCE(oh.on_hand, 0) AS variance,
           COUNT(*) OVER () AS total
    FROM pairs pr
    JOIN "ProductVariant" v ON v.id = pr.variant_id
    JOIN "Product" p ON p.id = v."productId"
    LEFT JOIN received rc
      ON rc.variant_id = pr.variant_id
     AND rc.supplier_id IS NOT DISTINCT FROM pr.supplier_id
    LEFT JOIN sold sd ON sd.variant_id = pr.variant_id
    LEFT JOIN on_hand oh ON oh.variant_id = pr.variant_id
    LEFT JOIN "Supplier" sup ON sup.id = pr.supplier_id
    WHERE (COALESCE(rc.received, 0) <> 0 OR COALESCE(sd.sold, 0) <> 0) ${search}
    ORDER BY COALESCE(sup.name, '') COLLATE "C" NULLS LAST,
             p."nameAr" COLLATE "C",
             v.options::text COLLATE "C",
             v.sku
    LIMIT ${take} OFFSET ${skip}`);
  res.json(
    listResult(
      req.query,
      rows.map(({ total: _total, ...row }) => row),
      Number(rows[0]?.total ?? 0),
    ),
  );
});
