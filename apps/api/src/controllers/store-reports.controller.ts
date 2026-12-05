import type { RequestHandler } from "express";
import { z } from "zod";
import { db, assert, json } from "../lib/db.js";
import { route } from "../utils/http.js";
import { D } from "../utils/money.js";

const range = z.object({
  from: z.coerce
    .date()
    .default(() => new Date(Date.now() - 30 * 86400000)),
  to: z.coerce.date().default(() => new Date()),
});

const statuses = [
  "NEW",
  "PREPARING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
] as const;

// Online store figures for one period: sales, status split, best sellers,
// shipping collected and the orders that came back.
export const handleGetStoreReports: RequestHandler = route(async (req, res) => {
  const { from, to } = range.parse(req.query);
  assert(
    from <= to && to.getTime() - from.getTime() <= 366 * 86400000,
    "RANGE_INVALID",
    "اختر فترة صحيحة لا تزيد عن سنة.",
    400,
  );
  const orders = await db.storeOrder.findMany({
    where: { createdAt: { gte: from, lte: to } },
    select: {
      id: true,
      number: true,
      status: true,
      total: true,
      subtotal: true,
      shipping: true,
      customerName: true,
      customerPhone: true,
      createdAt: true,
      saleId: true,
      notes: true,
      items: { select: { name: true, quantity: true, total: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  const live = orders.filter((o) => o.status !== "CANCELLED");
  const sum = (rows: typeof orders, pick: (o: (typeof orders)[number]) => any) =>
    rows.reduce((total, row) => total.plus(D(pick(row))), D(0));

  const products = new Map<
    string,
    { name: string; quantity: number; revenue: ReturnType<typeof D> }
  >();
  for (const order of live)
    for (const item of order.items) {
      const row = products.get(item.name) ?? {
        name: item.name,
        quantity: 0,
        revenue: D(0),
      };
      row.quantity += item.quantity;
      row.revenue = row.revenue.plus(D(item.total));
      products.set(item.name, row);
    }

  const saleIds = live
    .map((o) => o.saleId)
    .filter((id): id is string => Boolean(id));
  const returnedSaleIds = saleIds.length
    ? new Set(
        (
          await db.saleItem.findMany({
            where: { saleId: { in: saleIds }, returned: { gt: 0 } },
            select: { saleId: true },
          })
        ).map((r) => r.saleId),
      )
    : new Set<string>();
  const returned = live.filter((o) => o.saleId && returnedSaleIds.has(o.saleId));
  const cancelled = orders.filter((o) => o.status === "CANCELLED");

  res.json({
    data: {
      from: from.toISOString(),
      to: to.toISOString(),
      totals: {
        orders: orders.length,
        liveOrders: live.length,
        onlineSales: json(sum(live, (o) => o.total)),
        itemsSold: live.reduce(
          (n, o) => n + o.items.reduce((m, i) => m + i.quantity, 0),
          0,
        ),
        shippingCollected: json(sum(live, (o) => o.shipping)),
        cancelled: cancelled.length,
        cancelledValue: json(sum(cancelled, (o) => o.total)),
        returned: returned.length,
        averageOrder: live.length
          ? json(sum(live, (o) => o.total).div(live.length))
          : "0.00",
        converted: live.filter((o) => o.saleId).length,
      },
      byStatus: statuses.map((status) => ({
        status,
        count: orders.filter((o) => o.status === status).length,
        value: json(sum(orders.filter((o) => o.status === status), (o) => o.total)),
      })),
      topProducts: [...products.values()]
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 10)
        .map((p) => ({
          name: p.name,
          quantity: p.quantity,
          revenue: json(p.revenue),
        })),
      recentCancelled: cancelled.slice(0, 10).map((o) => ({
        id: o.id,
        number: o.number,
        customerName: o.customerName,
        customerPhone: o.customerPhone,
        total: json(o.total),
        createdAt: o.createdAt,
        reason: (o.notes ?? "").split("\n").pop() ?? "",
        returned: Boolean(o.saleId && returnedSaleIds.has(o.saleId)),
      })),
    },
  });
});
