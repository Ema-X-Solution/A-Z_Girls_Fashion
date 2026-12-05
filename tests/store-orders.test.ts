import express, { type NextFunction, type Request, type Response } from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import { db, type AppError } from "../apps/api/src/lib/db";
import { storeRouter } from "../apps/api/src/routes/store.routes";

const O = "11111111-1111-4111-8111-111111111111";
let order: any;
let updates: any[];
const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  const perms = (req.get("x-perms") ?? "store.orders.view,store.orders.manage").split(",");
  req.actor = { id: O, name: "T", email: "t@example.test", roles: ["X"], discountLimit: "0", permissions: perms };
  next();
});
app.use("/api", storeRouter);
app.use((error: AppError, _req: Request, res: Response, _next: NextFunction) => {
  res.status(error instanceof ZodError ? 400 : error.status ?? 500).json({ code: error.code });
});
beforeEach(() => {
  updates = [];
  order = { id: O, number: 5n, status: "NEW", saleId: null, notes: "", items: [] };
  vi.spyOn(db, "$transaction").mockImplementation(async (fn: any) => fn({
    $queryRaw: async () => [],
    storeOrder: {
      findUnique: async () => order,
      update: async ({ data }: any) => { updates.push(data); order = { ...order, ...data }; return order; },
    },
    auditLog: { create: async () => ({}) },
  }));
});
afterEach(() => vi.restoreAllMocks());
const status = (s: string) => request(app).patch(`/api/store/orders/${O}/status`).send({ status: s });

describe("store order permissions", () => {
  it("blocks viewing without store.orders.view and changing without store.orders.manage", async () => {
    expect((await request(app).get("/api/store/orders").set("x-perms", "products.view")).status).toBe(403);
    expect((await request(app).patch(`/api/store/orders/${O}/status`).set("x-perms", "store.orders.view").send({ status: "PREPARING" })).status).toBe(403);
    expect((await request(app).post(`/api/store/orders/${O}/convert`).set("x-perms", "store.orders.manage").send({})).status).toBe(403);
  });
});

describe("store order status flow", () => {
  it("moves forward one step at a time", async () => {
    expect((await status("SHIPPED")).body.code).toBe("INVALID_STATUS_CHANGE");
    expect((await status("PREPARING")).status).toBe(200);
    expect(updates[0]).toEqual({ status: "PREPARING" });
  });
  it("rejects CANCELLED through the status route", async () => {
    expect((await status("CANCELLED")).status).toBe(400);
  });
  it("cancels an unconverted order without touching stock", async () => {
    const res = await request(app).post(`/api/store/orders/${O}/cancel`).send({ reason: "العميل غير رأيه" });
    expect(res.status).toBe(200);
    expect(res.body.stockReturned).toBe(false);
    expect(updates[0].status).toBe("CANCELLED");
  });
  it("does not cancel delivered orders", async () => {
    order.status = "DELIVERED";
    const res = await request(app).post(`/api/store/orders/${O}/cancel`).send({ reason: "سبب كافي" });
    expect(res.status).toBe(409);
  });
  it("needs refund permission and a shift to cancel a converted order", async () => {
    order.saleId = "22222222-2222-4222-8222-222222222222";
    const res = await request(app).post(`/api/store/orders/${O}/cancel`).send({ reason: "سبب كافي" });
    expect(res.body.code).toBe("FORBIDDEN");
    const res2 = await request(app).post(`/api/store/orders/${O}/cancel`).set("x-perms", "store.orders.manage,sales.refund").send({ reason: "سبب كافي" });
    expect(res2.body.code).toBe("SHIFT_REQUIRED");
    expect(updates).toHaveLength(0);
  });
});
