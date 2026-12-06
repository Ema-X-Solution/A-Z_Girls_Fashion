import { exactOutCost } from "./fifo.js";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { id, money, paymentMethods } from "@az/shared";
import { type Tx, assert, audit } from "../lib/db.js";
import { type Actor } from "../middleware/auth.js";
import { D, returnAmount, round } from "../utils/money.js";
import { activeShift, stock } from "./operations.js";

export async function lockSupplier(tx: Tx, supplierId: string) {
  await tx.$queryRaw`SELECT id FROM "Supplier" WHERE id=${supplierId}::uuid FOR UPDATE`;
  const supplier = await tx.supplier.findUnique({ where: { id: supplierId } });
  assert(supplier, "NOT_FOUND", "Supplier not found", 404);
  return supplier;
}
// A return lowers the supplier payable only by the part that stayed on the
// account. Whatever the supplier handed back in cash was settled at the drawer,
// so counting the whole return here would move the payable twice.
const netReturned = (row?: { _sum: { total: any; refundAmount: any } }) =>
  D(row?._sum.total ?? 0).minus(D(row?._sum.refundAmount ?? 0));
export async function supplierBalance(tx: Tx, supplierId: string) {
  const supplier = await tx.supplier.findUniqueOrThrow({
    where: { id: supplierId },
  });
  const invoices = await tx.supplierInvoice.aggregate({
      where: { supplierId },
      _sum: { total: true },
    }),
    payments = await tx.supplierPayment.aggregate({
      where: { supplierId },
      _sum: { amount: true },
    }),
    credits = await tx.purchaseReturn.aggregate({
      where: { supplierId },
      _sum: { total: true, refundAmount: true },
    });
  const invoiced = invoices._sum.total ?? D(0),
    paid = payments._sum.amount ?? D(0),
    returned = netReturned(credits);
  return {
    openingBalance: supplier.openingBalance.toFixed(2),
    invoiced: invoiced.toFixed(2),
    paid: paid.toFixed(2),
    returned: returned.toFixed(2),
    balance: supplier.openingBalance
      .plus(invoiced)
      .minus(paid)
      .minus(returned)
      .toFixed(2),
  };
}
// Payments are recorded against the supplier, not against one invoice, so an
// invoice counts as paid when the account has nothing outstanding up to and
// including it: opening balance + its invoices − payments − credit returns.
// A cash refund is only allowed once that is true, because otherwise the return
// would have to come off the payable instead.
export async function invoicePaymentState(tx: Tx, invoiceId: string) {
  const invoice = await tx.supplierInvoice.findUniqueOrThrow({
      where: { id: invoiceId },
      select: { id: true, supplierId: true, createdAt: true },
    }),
    supplier = await tx.supplier.findUniqueOrThrow({
      where: { id: invoice.supplierId },
      select: { openingBalance: true },
    }),
    upTo: Prisma.SupplierInvoiceWhereInput = {
      OR: [
        { createdAt: { lt: invoice.createdAt } },
        { createdAt: invoice.createdAt, id: { lte: invoice.id } },
      ],
    },
    [invoiced, payments, credits] = await Promise.all([
      tx.supplierInvoice.aggregate({
        where: { supplierId: invoice.supplierId, ...upTo },
        _sum: { total: true },
      }),
      tx.supplierPayment.aggregate({
        where: { supplierId: invoice.supplierId },
        _sum: { amount: true },
      }),
      tx.purchaseReturn.aggregate({
        where: { supplierId: invoice.supplierId, invoice: { is: upTo } },
        _sum: { total: true, refundAmount: true },
      }),
    ]),
    outstanding = supplier.openingBalance
      .plus(invoiced._sum.total ?? 0)
      .minus(payments._sum.amount ?? 0)
      .minus(netReturned(credits));
  return {
    invoiced: (invoiced._sum.total ?? D(0)).toFixed(2),
    paid: (payments._sum.amount ?? D(0)).toFixed(2),
    outstanding: outstanding.toFixed(2),
    paidInFull: outstanding.lte(0),
  };
}
export async function supplierList(
  tx: Tx,
  q: string,
  pagination: { take: number; skip: number },
  financial: boolean,
) {
  const where = q
    ? {
        OR: [
          { name: { contains: q, mode: "insensitive" as const } },
          { code: { contains: q, mode: "insensitive" as const } },
          { phone: { contains: q } },
        ],
      }
    : {};
  const suppliers = await tx.supplier.findMany({
      where,
      ...pagination,
      orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    total = await tx.supplier.count({ where }),
    ids = suppliers.map((s) => s.id);
  if (!financial)
    return {
      data: suppliers.map(({ openingBalance: _balance, ...s }) => s),
      total,
    };
  const invoices = await tx.supplierInvoice.groupBy({
      by: ["supplierId"],
      where: { supplierId: { in: ids } },
      _sum: { total: true },
    }),
    payments = await tx.supplierPayment.groupBy({
      by: ["supplierId"],
      where: { supplierId: { in: ids } },
      _sum: { amount: true },
    }),
    credits = await tx.purchaseReturn.groupBy({
      by: ["supplierId"],
      where: { supplierId: { in: ids } },
      _sum: { total: true, refundAmount: true },
    });
  return {
    data: suppliers.map((s) => ({
      ...s,
      currentBalance: s.openingBalance
        .plus(invoices.find((i) => i.supplierId === s.id)?._sum.total ?? 0)
        .minus(payments.find((p) => p.supplierId === s.id)?._sum.amount ?? 0)
        .minus(netReturned(credits.find((c) => c.supplierId === s.id)))
        .toFixed(2),
    })),
    total,
  };
}
export const supplierPaymentSchema = z.object({
  amount: money.refine((v) => D(v).gt(0)),
  method: z.enum(paymentMethods),
  shiftId: id.optional(),
  reference: z.string().max(200).default(""),
  notes: z.string().max(1000).default(""),
});
export async function paySupplier(
  tx: Tx,
  actor: Actor,
  supplierId: string,
  input: z.infer<typeof supplierPaymentSchema>,
) {
  if (input.method === "CASH") {
    assert(
      input.shiftId,
      "SHIFT_REQUIRED",
      "Cash supplier payment requires your open shift",
      400,
    );
    await activeShift(tx, input.shiftId, actor);
  } else
    assert(
      !input.shiftId,
      "NONCASH_SHIFT",
      "Noncash payment must not reference a drawer shift",
      400,
    );
  const supplier = await lockSupplier(tx, supplierId);
  assert(supplier.active, "SUPPLIER_INACTIVE", "Supplier is inactive");
  const balance = await supplierBalance(tx, supplierId);
  assert(
    D(input.amount).lte(balance.balance),
    "SUPPLIER_OVERPAYMENT",
    "Payment exceeds the outstanding supplier balance",
    400,
  );
  const payment = await tx.supplierPayment.create({
    data: { supplierId, ...input, createdBy: actor.id },
  });
  if (input.method === "CASH")
    await tx.cashMovement.create({
      data: {
        shiftId: input.shiftId!,
        userId: actor.id,
        type: "SUPPLIER_PAYMENT",
        amount: D(input.amount).negated(),
        reference: payment.id,
        reason: `Supplier payment: ${supplier.name}`,
      },
    });
  await audit(tx, actor.id, "SUPPLIER_PAYMENT", payment.id, {
    supplierId,
    amount: payment.amount.toFixed(2),
    method: input.method,
  });
  return payment;
}
export const purchaseReturnSchema = z
  .object({
    reason: z.string().min(3).max(1000),
    // CREDIT leaves the value on the supplier balance; CASH means he handed the
    // money back at the drawer, so the return records a cash movement too. Cash
    // is only allowed once the invoice is paid (see returnPurchase).
    refund: z.enum(["CREDIT", "CASH"]).default("CREDIT"),
    shiftId: id.optional(),
    items: z
      .array(
        z.object({
          receiptItemId: id,
          quantity: z.number().int().positive().max(100000),
        }),
      )
      .min(1)
      .max(200),
  })
  .refine(
    (v) => new Set(v.items.map((i) => i.receiptItemId)).size === v.items.length,
    "Duplicate receipt items",
  )
  .refine(
    (v) => v.refund === "CREDIT" || !!v.shiftId,
    "A cash refund needs the open shift it was paid from",
  );
export async function returnPurchase(
  tx: Tx,
  actor: Actor,
  invoiceId: string,
  input: z.infer<typeof purchaseReturnSchema>,
) {
  const invoice = await tx.supplierInvoice.findUnique({
    where: { id: invoiceId },
    include: {
      receipt: {
        include: { purchase: true, items: { include: { purchaseItem: true } } },
      },
    },
  });
  assert(invoice, "NOT_FOUND", "Supplier invoice not found", 404);
  await lockSupplier(tx, invoice.supplierId);
  await tx.$queryRaw`SELECT id FROM "SupplierInvoice" WHERE id=${invoiceId}::uuid FOR UPDATE`;
  // Cash only comes back when there is nothing left on the account to net the
  // return against; an open invoice has to be settled by reducing the payable.
  const settlement = await invoicePaymentState(tx, invoiceId);
  assert(
    input.refund !== "CASH" || settlement.paidInFull,
    "PURCHASE_RETURN_UNPAID_CASH",
    "الفاتورة لسه عليها مستحقات، فمينفعش استرداد نقدي. ارجع القيمة على حساب المورد بدل الكاش.",
  );
  const returnId = crypto.randomUUID();
  let total = D(0);
  const lines = [];
  const inputs = input.items.map((line) => ({
    line,
    original: invoice.receipt.items.find((i) => i.id === line.receiptItemId),
  }));
  assert(
    inputs.every((i) => i.original),
    "INVALID_RECEIPT_ITEM",
    "Item does not belong to this invoice",
    400,
  );
  inputs.sort((a, b) =>
    a.original!.purchaseItem.variantId.localeCompare(
      b.original!.purchaseItem.variantId,
    ),
  );
  for (const { line, original } of inputs) {
    const item = original!;
    assert(
      line.quantity <= item.quantity - item.returned,
      "PURCHASE_RETURN_QUANTITY",
      "Return exceeds remaining received quantity",
    );
    const amount = returnAmount(
      item.lineTotal,
      item.quantity,
      item.returned,
      item.returnedAmount,
      line.quantity,
    );
    const priorCost = await exactOutCost(
      tx,
      returnId,
      "SUPPLIER_RETURN",
      item.purchaseItem.variantId,
    );
    await stock(tx, actor, {
      variantId: item.purchaseItem.variantId,
      locationId: invoice.receipt.purchase.locationId,
      quantity: -line.quantity,
      type: "SUPPLIER_RETURN",
      reference: returnId,
      reason: input.reason,
    });
    await tx.purchaseReceiptItem.update({
      where: { id: item.id },
      data: {
        returned: { increment: line.quantity },
        returnedAmount: { increment: amount },
      },
    });
    lines.push({
      receiptItemId: item.id,
      quantity: line.quantity,
      amount,
      inventoryCost: (
        await exactOutCost(
          tx,
          returnId,
          "SUPPLIER_RETURN",
          item.purchaseItem.variantId,
        )
      ).minus(priorCost),
    });
    total = total.plus(amount);
  }
  const cash = input.refund === "CASH";
  if (cash) {
    await activeShift(tx, input.shiftId!, actor);
  }
  const returned = await tx.purchaseReturn.create({
    data: {
      id: returnId,
      supplierId: invoice.supplierId,
      invoiceId,
      reason: input.reason,
      total: round(total),
      refundMethod: input.refund,
      refundAmount: cash ? round(total) : D(0),
      shiftId: cash ? input.shiftId : null,
      createdBy: actor.id,
      items: { create: lines },
    },
    include: { items: true },
  });
  if (cash)
    // The supplier pays the value back, so the drawer gains it.
    await tx.cashMovement.create({
      data: {
        shiftId: input.shiftId!,
        userId: actor.id,
        type: "SUPPLIER_RETURN",
        amount: round(total),
        reference: returned.id,
        reason: `Supplier return refund: ${invoice.supplierId}`,
      },
    });
  await audit(tx, actor.id, "SUPPLIER_RETURN", returned.id, {
    supplierId: invoice.supplierId,
    invoiceId,
    total: total.toFixed(2),
    refund: input.refund,
  });
  return returned;
}

export async function supplierStatement(
  tx: Tx,
  supplierId: string,
  limit: number,
  offset: number,
) {
  const supplier = await tx.supplier.findUnique({ where: { id: supplierId } });
  assert(supplier, "NOT_FOUND", "Supplier not found", 404);
  const data = await tx.$queryRaw`
    WITH entries AS (
      SELECT id, 0 AS priority, "createdAt", 'OPENING'::text AS type, ''::text AS reference, 'Opening balance'::text AS description, "openingBalance" AS debit, 0::numeric AS credit FROM "Supplier" WHERE id=${supplierId}::uuid
      UNION ALL SELECT id,1,"createdAt",'INVOICE',number::text,'Purchase receipt invoice',total,0::numeric FROM "SupplierInvoice" WHERE "supplierId"=${supplierId}::uuid
      UNION ALL SELECT id,1,"createdAt",'PAYMENT',reference,notes,0::numeric,amount FROM "SupplierPayment" WHERE "supplierId"=${supplierId}::uuid
      UNION ALL SELECT id,1,"createdAt",'RETURN',number::text,CASE WHEN "refundAmount">0 THEN reason||' — استرداد نقدي '||"refundAmount"::text ELSE reason END,0::numeric,total-"refundAmount" FROM "PurchaseReturn" WHERE "supplierId"=${supplierId}::uuid
    ), ledger AS (SELECT *,SUM(debit-credit) OVER (ORDER BY priority,"createdAt",id ROWS UNBOUNDED PRECEDING) AS balance FROM entries)
    SELECT id,"createdAt",type,reference,description,debit,credit,balance FROM ledger ORDER BY priority,"createdAt",id LIMIT ${limit} OFFSET ${offset}`;
  const counts = await Promise.all([
    tx.supplierInvoice.count({ where: { supplierId } }),
    tx.supplierPayment.count({ where: { supplierId } }),
    tx.purchaseReturn.count({ where: { supplierId } }),
  ]);
  return {
    supplier,
    summary: await supplierBalance(tx, supplierId),
    entries: data,
    total: 1 + counts.reduce((a, b) => a + b, 0),
  };
  }
