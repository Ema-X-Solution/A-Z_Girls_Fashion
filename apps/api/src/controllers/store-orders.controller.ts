import type { RequestHandler } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { id } from "@az/shared";
import { db, assert, audit, json, transaction } from "../lib/db.js";
import { actor } from "../middleware/auth.js";
import { route, uuid } from "../utils/http.js";
import { pagination, paginated } from "../utils/pagination.js";
import { checkout } from "../services/sale-checkout.js";
import { quoteSale } from "../services/sale-pricing.js";
import { refund } from "../services/sale-returns.js";
import { storeWarehouseIds } from "./store-settings.controller.js";

export const orderStatuses = ["NEW", "PREPARING", "SHIPPED", "DELIVERED", "CANCELLED"] as const;
// Forward flow only. Cancelling is a separate action (see cancel) because it may return stock.
export const nextStatus: Record<string, string[]> = {
  NEW: ["PREPARING"],
  PREPARING: ["SHIPPED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

const orderInclude = {
  items: true,
  customer: { select: { id: true, name: true, phone: true } },
  sale: { select: { id: true, number: true, receiptNumber: true, total: true, status: true } },
} satisfies Prisma.StoreOrderInclude;

export const handleGetStoreOrders: RequestHandler = route(async (req, res) => {
  const q = z.string().trim().max(100).optional().parse(req.query.q);
  const status = z.enum(orderStatuses).optional().parse(req.query.status || undefined);
  const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
  const from = date.optional().parse(req.query.from || undefined);
  const to = date.optional().parse(req.query.to || undefined);
  const customerId = id.optional().parse(req.query.customerId || undefined);
  const digits = q && /^\d+$/.test(q) ? q : null;
  const where: Prisma.StoreOrderWhereInput = {
    ...(status ? { status } : {}),
    ...(customerId ? { customerId } : {}),
    ...(from || to
      ? {
          createdAt: {
            ...(from ? { gte: new Date(`${from}T00:00:00+02:00`) } : {}),
            ...(to ? { lt: new Date(new Date(`${to}T00:00:00+02:00`).getTime() + 86400000) } : {}),
          },
        }
      : {}),
    ...(q
      ? {
          OR: [
            { customerName: { contains: q, mode: "insensitive" } },
            { customerPhone: { contains: q } },
            ...(digits && digits.length < 15 ? [{ number: BigInt(digits) }] : []),
          ],
        }
      : {}),
  };
  const current = pagination(req.query);
  const [rows, total] = await db.$transaction([
    db.storeOrder.findMany({
      where,
      include: { sale: { select: { id: true, number: true } }, _count: { select: { items: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: current.skip,
      take: current.take,
    }),
    db.storeOrder.count({ where }),
  ]);
  res.json(paginated(json(rows), total, current));
});

export const handleGetStoreOrder: RequestHandler = route(async (req, res) => {
  const order = await db.storeOrder.findUnique({ where: { id: uuid(req.params.id) }, include: orderInclude });
  assert(order, "NOT_FOUND", "الطلب غير موجود.", 404);
  res.json({ data: json(order) });
});

export const handlePatchStoreOrderStatus: RequestHandler = route(async (req, res) => {
  const { status } = z.object({ status: z.enum(["PREPARING", "SHIPPED", "DELIVERED"]) }).parse(req.body);
  const orderId = uuid(req.params.id);
  const updated = await transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "StoreOrder" WHERE id=${orderId}::uuid FOR UPDATE`;
    const order = await tx.storeOrder.findUnique({ where: { id: orderId } });
    assert(order, "NOT_FOUND", "الطلب غير موجود.", 404);
    assert(
      nextStatus[order.status]!.includes(status),
      "INVALID_STATUS_CHANGE",
      "لا يمكن نقل الطلب إلى هذه الحالة من حالته الحالية.",
      409,
    );
    const row = await tx.storeOrder.update({ where: { id: orderId }, data: { status }, include: orderInclude });
    await audit(tx, actor(req).id, "STORE_ORDER_STATUS", orderId, { from: order.status, to: status });
    return row;
  });
  res.json({ data: json(updated) });
});

const convertSchema = z.object({
  shiftId: id,
  cashierId: id.optional(),
  // Which of the store's warehouses fulfils the order. Defaults to the shift's own location.
  storeLocationId: id.optional(),
  // The invoice is priced from the current POS price list. When that differs from what
  // the customer was charged online, the caller must confirm it explicitly.
  acceptPosPrices: z.boolean().default(false),
});

function saleInput(order: any, extra: z.infer<typeof convertSchema>, total: string) {
  return {
    shiftId: extra.shiftId,
    ...(extra.cashierId ? { cashierId: extra.cashierId } : {}),
    ...(order.customerId ? { customerId: order.customerId } : {}),
    items: order.items.map((i: any) => ({
      variantId: i.variantId, quantity: i.quantity, discount: "0", discountType: "FIXED" as const,
    })),
    discount: "0",
    discountType: "FIXED" as const,
    payments: [{ method: "CARD" as const, amount: total, cardBrand: "Paymob", authorizationCode: "", cardLast4: "" }],
    notes: `طلب المتجر الإلكتروني رقم ${order.number}`,
  };
}

export const handleConvertStoreOrder: RequestHandler = route(async (req, res) => {
  const body = convertSchema.parse(req.body);
  const orderId = uuid(req.params.id);
  const result = await transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "StoreOrder" WHERE id=${orderId}::uuid FOR UPDATE`;
    const order = await tx.storeOrder.findUnique({ where: { id: orderId }, include: { items: true } });
    assert(order, "NOT_FOUND", "الطلب غير موجود.", 404);
    assert(order.status !== "CANCELLED", "ORDER_CANCELLED", "الطلب ملغي.", 409);
    assert(!order.saleId, "ALREADY_CONVERTED", "تم تحويل هذا الطلب إلى فاتورة بالفعل.", 409);
    const a = actor(req);
    // Stock must leave the store warehouse: the open shift has to sit on it.
    const shift = await tx.cashShift.findUnique({
      where: { id: body.shiftId },
      include: { register: true },
    });
    assert(shift, "SHIFT_REQUIRED", "الوردية غير موجودة.", 400);
    const warehouses = await storeWarehouseIds(tx);
    const rows = warehouses.length
      ? await tx.stockLocation.findMany({ where: { id: { in: warehouses } } })
      : [];
    assert(
      !warehouses.length || warehouses.includes(shift.register.locationId),
      "STORE_WAREHOUSE_MISMATCH",
      `الوردية المفتوحة على مخزن تاني. افتح وردية على واحد من مخازن المتجر (${rows.map((r: any) => r.name).join("، ") || "حددها من إعدادات المتجر"}) قبل تحويل الطلب، عشان المخزون مايخرجش من مخزن غلط.`,
      409,
    );
    const pricing = await quoteSale(tx, a, saleInput(order, body, "0") as any);
    const total = pricing.sum.total.toFixed(2);
    assert(
      body.acceptPosPrices || pricing.sum.total.eq(order.subtotal),
      "PRICE_MISMATCH",
      `سعر الفاتورة من قائمة أسعار الكاشير (${total}) يختلف عن إجمالي أصناف الطلب (${order.subtotal.toFixed(2)}). أكد المتابعة بأسعار الكاشير.`,
      409,
    );
    const fulfil = body.storeLocationId ?? shift.register.locationId;
    assert(
      !warehouses.length || warehouses.includes(fulfil),
      "STORE_WAREHOUSE_INVALID",
      "المخزن المختار مش من مخازن المتجر. اختر مخزن من القائمة.",
      409,
    );
    const sale = await checkout(tx, a, saleInput(order, body, total) as any, {
      stockLocationId: fulfil,
    });
    await tx.storeOrder.update({ where: { id: orderId }, data: { saleId: sale.id } });
    await audit(tx, a.id, "STORE_ORDER_CONVERT", orderId, { saleId: sale.id });
    return tx.storeOrder.findUniqueOrThrow({ where: { id: orderId }, include: orderInclude });
  });
  res.status(201).json({ data: json(result) });
});

const cancelSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
  // Needed only when the order was already converted to a sale: the refund runs in an open shift.
  shiftId: id.optional(),
});

export const handleCancelStoreOrder: RequestHandler = route(async (req, res) => {
  const body = cancelSchema.parse(req.body);
  const orderId = uuid(req.params.id);
  const result = await transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "StoreOrder" WHERE id=${orderId}::uuid FOR UPDATE`;
    const order = await tx.storeOrder.findUnique({ where: { id: orderId } });
    assert(order, "NOT_FOUND", "الطلب غير موجود.", 404);
    assert(
      ["NEW", "PREPARING", "SHIPPED"].includes(order.status),
      "INVALID_STATUS_CHANGE",
      "لا يمكن إلغاء طلب تم تسليمه أو ملغي بالفعل.",
      409,
    );
    let stockReturned = false;
    if (order.saleId) {
      const a = actor(req);
      assert(
        a.permissions.includes("sales.refund"),
        "FORBIDDEN",
        "إلغاء طلب محوّل إلى فاتورة يحتاج صلاحية المرتجعات.",
        403,
      );
      assert(body.shiftId, "SHIFT_REQUIRED", "اختر وردية مفتوحة لإرجاع المخزون ورد المبلغ.", 400);
      const sale = await tx.saleItem.findMany({ where: { saleId: order.saleId } });
      const open = sale.filter((i) => i.quantity - i.returned > 0);
      if (open.length)
        await refund(tx, a, order.saleId, {
          shiftId: body.shiftId,
          reason: `إلغاء طلب المتجر رقم ${order.number}: ${body.reason}`,
          reasonType: "CHANGE_MIND",
          method: "CARD",
          items: open.map((i) => ({ saleItemId: i.id, quantity: i.quantity - i.returned, sellable: true })),
        });
      stockReturned = open.length > 0;
    }
    const row = await tx.storeOrder.update({
      where: { id: orderId },
      data: { status: "CANCELLED", notes: `${order.notes ? order.notes + "\n" : ""}سبب الإلغاء: ${body.reason}` },
      include: orderInclude,
    });
    await audit(tx, actor(req).id, "STORE_ORDER_CANCEL", orderId, { stockReturned, reason: body.reason });
    return { row, stockReturned };
  });
  res.json({ data: json(result.row), stockReturned: result.stockReturned });
});

