import { afterAll, beforeAll, describe, expect, it } from "vitest";
import EmbeddedPostgres from "embedded-postgres";
import { mkdtemp, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createServer as createSocketServer } from "node:net";
import request from "supertest";

const origin = "http://localhost:5173",
  password = randomBytes(24).toString("hex");
let pg: any, db: any, app: any, owner: any, location: any, register: any;

const send = (who: any, path: string, body: any) =>
  who.agent
    .post(`/api${path}`)
    .set("Origin", origin)
    .set("X-CSRF-Token", who.csrf)
    .set("Idempotency-Key", crypto.randomUUID())
    .send(body);
const get = (who: any, path: string) =>
  who.agent.get(`/api${path}`).set("Origin", origin);

beforeAll(async () => {
  const port = await new Promise<number>((done) => {
    const socket = createSocketServer();
    socket.listen(0, "127.0.0.1", () => {
      const address = socket.address() as { port: number };
      socket.close(() => done(address.port));
    });
  });
  await mkdir(".test-data", { recursive: true });
  pg = new EmbeddedPostgres({
    databaseDir: await mkdtemp(resolve(".test-data/purchase-return-")),
    user: "az_test",
    password,
    port,
    persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    postgresFlags: ["-h", "127.0.0.1"],
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase("az_test");
  process.env.DATABASE_URL = `postgresql://az_test:${password}@127.0.0.1:${port}/az_test`;
  process.env.APP_ORIGIN = origin;
  process.env.NODE_ENV = "test";
  execFileSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy", "--schema", "apps/api/prisma/schema.prisma"],
    { env: process.env, stdio: "pipe" },
  );
  execFileSync(
    process.execPath,
    ["--import", "tsx", "apps/api/prisma/initialize.ts"],
    { env: { ...process.env, INITIAL_OWNER_EMAIL: "owner@example.test", INITIAL_OWNER_PASSWORD: password }, stdio: "pipe" },
  );
  app = (await import("../apps/api/src/app.js")).default;
  db = (await import("../apps/api/src/lib/db.js")).db;
  const settings = await db.systemSetting.findUniqueOrThrow({ where: { key: "store" } });
  await db.systemSetting.update({
    where: { key: "store" },
    data: { value: { ...(settings.value as Record<string, any>), taxRate: "0" } },
  });
  const agent = request.agent(app);
  expect(
    (await agent.post("/api/auth/login").set("Origin", origin).send({ email: "owner@example.test", password })).status,
  ).toBe(200);
  const me = await agent.get("/api/auth/me");
  owner = { agent, csrf: me.body.data.csrf, user: me.body.data };
  location = await db.stockLocation.findFirstOrThrow();
  register = await db.register.findFirstOrThrow();
}, 180000);

afterAll(async () => {
  await db?.$disconnect();
  await pg?.stop();
}, 180000);

describe("purchase return for a supplier", () => {
  let supplier: any, v1: any, v2: any, purchase: any, shift: any;

  const stockOf = async (variantId: string) =>
    (
      await db.stockBalance.findUniqueOrThrow({
        where: { variantId_locationId: { variantId, locationId: location.id } },
      })
    ).quantity;
  const balanceOf = async () =>
    (await get(owner, `/suppliers/${supplier.id}/statement`)).body.data.summary.balance;

  it("receives a purchase and sells part of it", async () => {
    const category = await db.category.findFirstOrThrow();
    supplier = (await send(owner, "/suppliers", { name: "مورد اختبار المرتجع" })).body.data;
    const product = await send(owner, "/products", {
      nameAr: "فستان اختبار مرتجع المشتريات",
      sku: "RET-DRESS",
      categoryId: category.id,
      primarySupplierId: supplier.id,
      variants: [
        { sku: "RET-DRESS-12", options: { المقاس: "12", اللون: "أزرق" }, price: "150", cost: "100" },
        { sku: "RET-DRESS-10", options: { المقاس: "10", اللون: "أحمر" }, price: "150", cost: "100" },
      ],
    });
    expect(product.status).toBe(201);
    [v1, v2] = product.body.data.variants;
    purchase = await send(owner, "/purchases", {
      supplierId: supplier.id,
      locationId: location.id,
      items: [
        { variantId: v1.id, quantity: 10, unitCost: "100", salePrice: "150" },
        { variantId: v2.id, quantity: 5, unitCost: "100", salePrice: "150" },
      ],
    });
    expect(purchase.status).toBe(201);
    await send(owner, `/purchases/${purchase.body.data.id}/approve`, {});
    const received = await send(owner, `/purchases/${purchase.body.data.id}/receive`, {
      items: purchase.body.data.items.map((item: any) => ({ purchaseItemId: item.id, quantity: item.quantity })),
    });
    expect(received.status).toBe(200);
    expect(await stockOf(v1.id)).toBe(10);
    expect(Number(await balanceOf())).toBe(1500);

    shift = await send(owner, "/shifts/open", { registerId: register.id, openingCash: "0" });
    expect(shift.status).toBe(201);
    const sale = await send(owner, "/sales", {
      shiftId: shift.body.data.id,
      items: [{ variantId: v1.id, quantity: 3 }],
      payments: [{ method: "CASH", amount: "450" }],
    });
    expect(sale.status).toBe(201);
    expect(await stockOf(v1.id)).toBe(7);
  });

  it("returns two pieces against the supplier balance", async () => {
    const context = await get(owner, `/purchases/${purchase.body.data.id}/return-context`);
    expect(context.status).toBe(200);
    const line = context.body.data.lines.find((l: any) => l.sku === "RET-DRESS-12");
    expect(line).toMatchObject({ received: 10, returned: 0, remaining: 10, stock: 7 });

    const returned = await send(owner, `/supplier-invoices/${context.body.data.invoiceId}/returns`, {
      reason: "مقاس غير مطلوب",
      refund: "CREDIT",
      items: [{ receiptItemId: line.receiptItemId, quantity: 2 }],
    });
    expect(returned.status).toBe(200);
    expect(returned.body.data.number).toBe("1");
    expect(Number(returned.body.data.total)).toBe(200);
    expect(returned.body.data.refundMethod).toBe("CREDIT");
    expect(Number(returned.body.data.refundAmount)).toBe(0);
    expect(await stockOf(v1.id)).toBe(5);
    expect(Number(await balanceOf())).toBe(1300);
    expect(await db.cashMovement.count({ where: { type: "SUPPLIER_RETURN" } })).toBe(0);
  });

  it("refuses more than the remaining received quantity", async () => {
    const context = await get(owner, `/purchases/${purchase.body.data.id}/return-context`);
    const line = context.body.data.lines.find((l: any) => l.sku === "RET-DRESS-12");
    expect(line.remaining).toBe(8);
    const refused = await send(owner, `/supplier-invoices/${context.body.data.invoiceId}/returns`, {
      reason: "كمية أكبر من المتاح",
      refund: "CREDIT",
      items: [{ receiptItemId: line.receiptItemId, quantity: 9 }],
    });
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe("PURCHASE_RETURN_QUANTITY");
    expect(await stockOf(v1.id)).toBe(5);
  });

  it("pays one piece back in cash and records the drawer movement", async () => {
    const context = await get(owner, `/purchases/${purchase.body.data.id}/return-context`);
    const line = context.body.data.lines.find((l: any) => l.sku === "RET-DRESS-12");
    const returned = await send(owner, `/supplier-invoices/${context.body.data.invoiceId}/returns`, {
      reason: "استرداد نقدي",
      refund: "CASH",
      shiftId: shift.body.data.id,
      items: [{ receiptItemId: line.receiptItemId, quantity: 1 }],
    });
    expect(returned.status).toBe(200);
    expect(returned.body.data.number).toBe("2");
    expect(returned.body.data.refundMethod).toBe("CASH");
    expect(Number(returned.body.data.refundAmount)).toBe(100);
    const movement = await db.cashMovement.findFirstOrThrow({ where: { type: "SUPPLIER_RETURN" } });
    expect(movement.amount.toFixed(2)).toBe("100.00");
    expect(movement.shiftId).toBe(shift.body.data.id);
    expect(await stockOf(v1.id)).toBe(4);
    expect(Number(await balanceOf())).toBe(1200);
  });

  it("refuses a return the shelf can no longer cover", async () => {
    const sale = await send(owner, "/sales", {
      shiftId: shift.body.data.id,
      items: [{ variantId: v1.id, quantity: 4 }],
      payments: [{ method: "CASH", amount: "600" }],
    });
    expect(sale.status).toBe(201);
    expect(await stockOf(v1.id)).toBe(0);
    const context = await get(owner, `/purchases/${purchase.body.data.id}/return-context`);
    const line = context.body.data.lines.find((l: any) => l.sku === "RET-DRESS-12");
    expect(line.remaining).toBe(7);
    expect(line.stock).toBe(0);
    const refused = await send(owner, `/supplier-invoices/${context.body.data.invoiceId}/returns`, {
      reason: "مرتجع بدون رصيد في المخزن",
      refund: "CREDIT",
      items: [{ receiptItemId: line.receiptItemId, quantity: 1 }],
    });
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe("INSUFFICIENT_STOCK");
  });

  it("lists the documents in the returns tab with the same numbers", async () => {
    const list = await get(owner, "/purchase-returns?page=1&pageSize=25");
    expect(list.status).toBe(200);
    expect(list.body.total).toBe(2);
    const [latest, first] = list.body.data;
    expect(latest.number).toBe("2");
    expect(latest.invoice.number).toBe("1");
    expect(latest.supplier.name).toBe("مورد اختبار المرتجع");
    expect(latest.quantity).toBe(1);
    expect(latest.refundMethod).toBe("CASH");
    expect(first.number).toBe("1");
    const document = await get(owner, `/purchase-returns/${first.id}`);
    expect(document.status).toBe(200);
    expect(document.body.data.items).toHaveLength(1);
    expect(document.body.data.items[0].receiptItem.purchaseItem.variant.product.nameAr).toBe(
      "فستان اختبار مرتجع المشتريات",
    );
  });
});
