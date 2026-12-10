import { selectableCashierScope } from "../services/cashier-selection.js";
import { userOptions } from "../services/user-options.js";
import { listResult } from "../utils/pagination.js";
import type { RequestHandler } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import {
  checkoutSchema,
  customerPhoneKey,
  customerPhoneSearch,
} from "@az/shared";
import { db, assert, json, audit } from "../lib/db.js";
import { actor } from "../middleware/auth.js";
import {
  checkout,
  once,
  refund,
  returnSchema,
} from "../services/operations.js";
import { route, uuid, page, hasCosts } from "../utils/http.js";
import { D } from "../utils/money.js";

type SaleRef = { id: string; number: string; receiptNumber: string | null };

// A customer comes back without the receipt, so the cashier finds the invoice
// from the phone. Phones are stored normalized on the customer, so national
// (01069017890), international (+20 10 69017890) and tail (69017890) queries
// are matched through the same key the customer search uses. Short digit runs
// stay invoice-number searches.
const PHONE_QUERY_MIN_DIGITS = 6;

async function customerIdsForPhone(value: string) {
  const digits = customerPhoneSearch(value);
  if (!digits) return [];
  const patterns = [
    ...new Set([digits, customerPhoneKey(digits), digits.replace(/^0+/, "")]),
  ].filter((pattern) => pattern.length >= PHONE_QUERY_MIN_DIGITS);
  if (!patterns.length) return [];
  const rows = await db.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT id FROM "Customer"
    WHERE ${Prisma.join(
      patterns.map(
        (pattern) =>
          Prisma.sql`customer_phone_key(phone) LIKE ${`%${pattern}%`}`,
      ),
      " OR ",
    )}
    LIMIT 200`);
  return rows.map((row) => row.id);
}

// Display-only figures for an invoice: what was returned from it, what is left
// after returns, and the exchange invoice(s) it is linked to. Sale.total itself
// is never changed.
async function netInfo(sales: { id: string; total: Prisma.Decimal }[]) {
  const ids = sales.map((s) => s.id);
  const [returned, exchanges] = await Promise.all([
    db.saleReturn.groupBy({
      by: ["saleId"],
      where: { saleId: { in: ids } },
      _sum: { total: true },
    }),
    db.exchange.findMany({
      where: {
        OR: [{ originalSaleId: { in: ids } }, { replacementSaleId: { in: ids } }],
      },
      select: { originalSaleId: true, replacementSaleId: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const linkedIds = [
    ...new Set(exchanges.flatMap((e) => [e.originalSaleId, e.replacementSaleId])),
  ];
  const refs = new Map<string, SaleRef>(
    (
      await db.sale.findMany({
        where: { id: { in: linkedIds } },
        select: { id: true, number: true, receiptNumber: true },
      })
    ).map((r) => [
      r.id,
      { id: r.id, number: r.number.toString(), receiptNumber: r.receiptNumber },
    ]),
  );
  const returnedBySale = new Map(
    returned.map((r) => [r.saleId, r._sum.total ?? D(0)]),
  );
  return new Map(
    sales.map((s) => {
      const back = returnedBySale.get(s.id) ?? D(0);
      return [
        s.id,
        {
          returnedTotal: back.toFixed(2),
          netTotal: s.total.minus(back).toFixed(2),
          exchangedTo: exchanges
            .filter((e) => e.originalSaleId === s.id)
            .map((e) => refs.get(e.replacementSaleId))
            .filter(Boolean),
          exchangedFrom:
            exchanges
              .filter((e) => e.replacementSaleId === s.id)
              .map((e) => refs.get(e.originalSaleId))
              .find(Boolean) ?? null,
        },
      ] as const;
    }),
  );
}

export const handlePostSales: RequestHandler = route(async (req, res) => {
  const input = checkoutSchema.parse(req.body);
  const result = await once(
    actor(req),
    req.get("Idempotency-Key"),
    "checkout",
    input,
    (tx) => checkout(tx, actor(req), input),
  );
  res.status(201).json({ data: safeSale(result, hasCosts(req)) });
});

function safeSale(s: any, costs: boolean) {
  const out = json(s);
  function scrub(v: any) {
    if (!v || typeof v !== "object") return;
    for (const key of Object.keys(v)) {
      if (
        key === "passwordHash" ||
        (!costs &&
          ["unitCost", "cost", "inventoryCost", "costTotal"].includes(key))
      )
        delete v[key];
      else scrub(v[key]);
    }
  }
  scrub(out);
  return out;
}

export const handleGetSales: RequestHandler = route(async (req, res) => {
  const where: Prisma.SaleWhereInput = actor(req).permissions.includes(
    "sales.view_all",
  )
    ? {}
    : { OR: [{ userId: actor(req).id }, { operatorId: actor(req).id }] };
  const searchVal = (req.query.barcode || req.query.number || req.query.search)
    ?.toString()
    .trim();
  if (searchVal) {
    const value = z.string().max(64).parse(searchVal);
    const orConditions: Prisma.SaleWhereInput[] = [
      { receiptNumber: { contains: value, mode: "insensitive" } },
      {
        items: { some: { barcode: { contains: value, mode: "insensitive" } } },
      },
      { items: { some: { sku: { contains: value, mode: "insensitive" } } } },
    ];
    if (/^\d{1,18}$/.test(value)) {
      try {
        orConditions.push({ number: BigInt(value) });
      } catch {
        // Values outside JavaScript's safe BigInt parsing range are still searched by text.
      }
    }
    const phoneCustomers = await customerIdsForPhone(value);
    if (phoneCustomers.length)
      orConditions.push({ customerId: { in: phoneCustomers } });
    where.AND = [
      ...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []),
      { OR: orConditions },
    ];
  }
  const [data, total] = await Promise.all([
    db.sale.findMany({
      where,
      include: {
        items: true,
        payments: true,
        user: { select: { name: true } },
        customer: { select: { name: true, phone: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...page(req.query),
    }),
    db.sale.count({ where }),
  ]);
  const info = await netInfo(data);
  res.json(
    listResult(
      req.query,
      data.map((s) => ({ ...safeSale(s, hasCosts(req)), ...info.get(s.id) })),
      total,
    ),
  );
});

export const handleGetSalesById: RequestHandler = route(async (req, res) => {
  const s = await db.sale.findUnique({
    where: { id: uuid(req.params.id) },
    include: {
      items: true,
      payments: true,
      user: { select: { name: true } },
      customer: { select: { name: true, phone: true, address: true } },
      returns: {
        include: { items: true, user: { select: { name: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  assert(s, "NOT_FOUND", "Sale not found", 404);
  assert(
    s.userId === actor(req).id ||
      s.operatorId === actor(req).id ||
      actor(req).permissions.includes("sales.view_all"),
    "FORBIDDEN",
    "Access denied",
    403,
  );
  const out = {
    ...safeSale(s, hasCosts(req)),
    ...(await netInfo([s])).get(s.id),
  };
  if (!hasCosts(req))
    for (const r of out.returns) for (const i of r.items) delete i.cost;
  res.json({ data: out });
});

export const handlePostSalesByIdReturns: RequestHandler = route(
  async (req, res) => {
    const saleId = uuid(req.params.id),
      input = returnSchema.parse(req.body);
    res.json({
      data: safeSale(
        await once(
          actor(req),
          req.get("Idempotency-Key"),
          `refund:${saleId}`,
          input,
          (tx) => refund(tx, actor(req), saleId, input),
        ),
        hasCosts(req),
      ),
    });
  },
);

// Retired: the legacy full-refund/full-tender exchange flow was replaced by
// the net exchange endpoints (quote then net). The route stays as an explicit
// 410 so stale callers fail loudly with zero stock, cash, return or sale writes.
export const handlePostSalesByIdExchanges: RequestHandler = route(() => {
  assert(
    false,
    "EXCHANGE_ROUTE_RETIRED",
    "تم إيقاف مسار الاستبدال القديم. استخدم مسار الاستبدال الجديد: /api/sales/:id/exchanges/quote ثم /api/sales/:id/exchanges/net.",
    410,
  );
});

export const changeCashierSchema = z.object({ cashierId: z.string().uuid() });

// The cashier on an invoice is what reports and commission read, so a
// correction moves the whole attribution and nothing else: the shift is the
// cash drawer the money actually landed in, so it stays with the invoice, and
// operatorId keeps whoever rang it up. Exchange invoices are one attribution
// unit (the replacement counts for the original invoice's seller), so changing
// one side alone would leave the pair disagreeing: that change is refused with
// a clear message instead of being resolved behind the user's back.
export const handlePostSalesByIdCashier: RequestHandler = route(
  async (req, res) => {
    const saleId = uuid(req.params.id),
      input = changeCashierSchema.parse(req.body),
      me = actor(req);
    const result = await db.$transaction(async (tx) => {
      const sale = await tx.sale.findUnique({
        where: { id: saleId },
        select: {
          id: true,
          number: true,
          receiptNumber: true,
          userId: true,
          operatorId: true,
          shiftId: true,
          user: { select: { name: true } },
        },
      });
      assert(sale, "NOT_FOUND", "الفاتورة غير موجودة", 404);
      assert(
        sale.userId === me.id ||
          sale.operatorId === me.id ||
          me.permissions.includes("sales.view_all"),
        "FORBIDDEN",
        "ليس لديك صلاحية عرض هذه الفاتورة",
        403,
      );
      const exchange = await tx.exchange.findFirst({
        where: {
          OR: [
            { originalSaleId: sale.id },
            { replacementSaleId: sale.id },
          ],
        },
        select: { originalSaleId: true, replacementSaleId: true },
      });
      if (exchange) {
        const otherId =
          exchange.originalSaleId === sale.id
            ? exchange.replacementSaleId
            : exchange.originalSaleId;
        const other = await tx.sale.findUnique({
          where: { id: otherId },
          select: { number: true, receiptNumber: true },
        });
        const ref = other
          ? (other.receiptNumber ?? `#${other.number}`)
          : "فاتورة الاستبدال";
        assert(
          false,
          "EXCHANGE_CASHIER_LOCKED",
          `الفاتورة دي جزء من استبدال مع ${ref}. الكاشير في الاستبدال بيتحسب على بائع الفاتورة الأصلية، فتغييره من هنا هيخلي الفاتورتين مختلفين — التغيير مش مسموح على فواتير الاستبدال.`,
          409,
        );
      }
      assert(
        sale.userId !== input.cashierId,
        "CASHIER_UNCHANGED",
        "الفاتورة مسجلة بالفعل على الكاشير ده.",
        400,
      );
      const cashier = await tx.user.findFirst({
        where: {
          AND: [
            selectableCashierScope(me),
            { id: input.cashierId },
            { active: true },
          ],
        },
        select: { id: true, name: true },
      });
      assert(
        cashier,
        "CASHIER_INVALID",
        "الاسم المختار غير متاح لهذا الحساب. اختر اسمًا من قائمة الكاشير.",
        400,
      );
      // Only the attribution moves: the posted receipt snapshot is immutable
      // (a database trigger refuses any change to it) and the shift keeps the
      // drawer the money actually landed in.
      await tx.sale.update({
        where: { id: sale.id },
        data: { userId: cashier.id },
      });
      await audit(tx, me.id, "CASHIER_CHANGE", sale.id, {
        invoice: sale.receiptNumber ?? `#${sale.number}`,
        from: { id: sale.userId, name: sale.user.name },
        to: { id: cashier.id, name: cashier.name },
        shiftId: sale.shiftId,
      });
      return {
        id: sale.id,
        number: sale.number.toString(),
        receiptNumber: sale.receiptNumber,
        cashier: { id: cashier.id, name: cashier.name },
        previousCashier: { id: sale.userId, name: sale.user.name },
        shiftId: sale.shiftId,
      };
    });
    res.json({ data: result });
  },
);

export const handleGetSelectableCashiers: RequestHandler = route(
  async (req, res) => {
    const scope = selectableCashierScope(actor(req));
    if (
      req.query.offset !== undefined ||
      req.query.q !== undefined ||
      req.query.selected !== undefined
    ) {
      res.json(await userOptions(req.query, scope));
      return;
    }
    res.json({
      data: await db.user.findMany({
        where: scope,
        select: { id: true, name: true, employeeCode: true },
        orderBy: { name: "asc" },
      }),
    });
  },
);
