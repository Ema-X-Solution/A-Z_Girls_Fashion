import { listResult } from "../utils/pagination.js";
import type { RequestHandler } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db, assert } from "../lib/db.js";
import { route, uuid, page } from "../utils/http.js";
import { invoicePaymentState } from "../services/supplier-accounts.js";

const variantSelect = {
  sku: true,
  options: true,
  product: { select: { nameAr: true } },
} as const;

// Everything the return form needs for one received invoice: the lines that can
// still go back, how much of each already went back, and the stock on the shelf
// right now so the form can warn before the server refuses the quantity.
export const handleGetPurchaseReturnContext: RequestHandler = route(
  async (req, res) => {
    const purchaseId = uuid(req.params.id);
    const invoice = await db.supplierInvoice.findFirst({
      where: { receipt: { purchaseId } },
      include: {
        supplier: { select: { id: true, name: true } },
        receipt: {
          include: {
            purchase: { include: { location: { select: { id: true, name: true } } } },
            items: { include: { purchaseItem: { include: { variant: { select: variantSelect } } } } },
          },
        },
      },
    });
    assert(invoice, "PURCHASE_NOT_RECEIVED", "الفاتورة لم تُستلم بعد، فلا يوجد مرتجع.", 404);
    const locationId = invoice.receipt.purchase.location.id,
      variantIds = invoice.receipt.items.map((item) => item.purchaseItem.variantId);
    const balances = await db.stockBalance.findMany({
      where: { locationId, variantId: { in: variantIds } },
      select: { variantId: true, quantity: true },
    });
    const stockOf = new Map(balances.map((b) => [b.variantId, b.quantity]));
    // Whether the invoice is settled decides the settlement choice in the form:
    // cash only when nothing is owed, otherwise the return cuts the payable.
    const settlement = await invoicePaymentState(db, invoice.id);
    res.json({
      data: {
        invoiceId: invoice.id,
        invoiceNumber: invoice.number.toString(),
        supplierName: invoice.supplier.name,
        locationName: invoice.receipt.purchase.location.name,
        paidInFull: settlement.paidInFull,
        paid: settlement.paid,
        outstanding: settlement.outstanding,
        lines: invoice.receipt.items.map((item) => ({
          receiptItemId: item.id,
          variantId: item.purchaseItem.variantId,
          productName: item.purchaseItem.variant.product.nameAr,
          sku: item.purchaseItem.variant.sku,
          options: item.purchaseItem.variant.options,
          received: item.quantity,
          returned: item.returned,
          remaining: item.quantity - item.returned,
          unitCost: item.unitCost.toFixed(2),
          lineTotal: item.lineTotal.toFixed(2),
          stock: stockOf.get(item.purchaseItem.variantId) ?? 0,
        })),
      },
    });
  },
);

export const handleGetPurchaseReturns: RequestHandler = route(async (req, res) => {
  const from = z.coerce.date().optional().parse(req.query.from || undefined),
    to = z.coerce.date().optional().parse(req.query.to || undefined),
    q = z.string().trim().max(100).default("").parse(req.query.q);
  const where: Prisma.PurchaseReturnWhereInput = {
    ...(from || to
      ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
      : {}),
    ...(q
      ? {
          OR: [
            { supplier: { name: { contains: q, mode: "insensitive" } } },
            { reason: { contains: q, mode: "insensitive" } },
            ...(/^\d+$/.test(q) ? [{ number: BigInt(q) }] : []),
          ],
        }
      : {}),
  };
  const [data, total] = await Promise.all([
    db.purchaseReturn.findMany({
      where,
      include: {
        supplier: { select: { id: true, name: true } },
        invoice: { select: { id: true, number: true } },
        items: { select: { id: true, quantity: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...page(req.query),
    }),
    db.purchaseReturn.count({ where }),
  ]);
  res.json(
    listResult(
      req.query,
      data.map((row) => ({
        ...row,
        number: row.number.toString(),
        invoice: { ...row.invoice, number: row.invoice.number.toString() },
        quantity: row.items.reduce((sum, item) => sum + item.quantity, 0),
      })),
      total,
    ),
  );
});

export const handleGetPurchaseReturnById: RequestHandler = route(async (req, res) => {
  const returned = await db.purchaseReturn.findUnique({
    where: { id: uuid(req.params.id) },
    include: {
      supplier: { select: { id: true, name: true, phone: true } },
      invoice: { select: { id: true, number: true, createdAt: true } },
      shift: { select: { id: true, register: { select: { name: true } } } },
      items: {
        include: {
          receiptItem: {
            include: { purchaseItem: { include: { variant: { select: variantSelect } } } },
          },
        },
      },
    },
  });
  assert(returned, "NOT_FOUND", "مستند المرتجع غير موجود.", 404);
  res.json({
    data: {
      ...returned,
      number: returned.number.toString(),
      invoice: { ...returned.invoice, number: returned.invoice.number.toString() },
    },
  });
});
