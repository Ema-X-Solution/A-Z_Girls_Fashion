import { beforeAll, afterAll, describe, it, expect } from "vitest";
import EmbeddedPostgres from "embedded-postgres";
import { mkdtemp, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createServer as createSocketServer } from "node:net";
import request from "supertest";
import type { Express } from "express";
import type { PrismaClient } from "@prisma/client";

// Real PostgreSQL flow for converting a store order into a sale and cancelling
// it afterwards. Runs against an isolated embedded database only.
const origin = "http://localhost:5173";
const password = randomBytes(24).toString("hex");
let pg: EmbeddedPostgres,
  db: PrismaClient,
  app: Express,
  owner: any,
  location: any,
  second: any,
  branch: any,
  register: any,
  shift: any;
let pgStarted = false;

const availablePort = () =>
  new Promise<number>((done) => {
    const socket = createSocketServer();
    socket.listen(0, "127.0.0.1", () => {
      const address = socket.address() as { port: number };
      socket.close(() => done(address.port));
    });
  });

async function login(email: string) {
  const agent = request.agent(app);
  const r = await agent
    .post("/api/auth/login")
    .set("Origin", origin)
    .send({ email, password });
  expect(r.status).toBe(200);
  const me = await agent.get("/api/auth/me");
  return { agent, csrf: me.body.data.csrf, user: me.body.data };
}

const post = (who: any, path: string, body: any) =>
  who.agent
    .post(`/api${path}`)
    .set("Origin", origin)
    .set("X-CSRF-Token", who.csrf)
    .set("Idempotency-Key", randomBytes(16).toString("hex"))
    .send(body);

const stockAt = async (variantId: string) => {
  const row = await db.stockBalance.findUnique({
    where: { variantId_locationId: { variantId, locationId: location.id } },
  });
  return Number(row?.quantity ?? 0);
};

async function makeOrder(variant: any, quantity: number, unitPrice: string) {
  const subtotal = (Number(unitPrice) * quantity).toFixed(2);
  return db.storeOrder.create({
    data: {
      customerName: "عميلة المتجر",
      customerPhone: "01012345678",
      governorate: "الإسكندرية",
      address: "شارع النصر، الدور الثالث",
      subtotal,
      total: subtotal,
      items: {
        create: {
          variantId: variant.id,
          name: "فستان بناتي شيفون",
          sku: variant.sku ?? "",
          size: "6 سنوات",
          color: "وردي",
          quantity,
          unitPrice,
          total: subtotal,
        },
      },
    },
  });
}

let fixture: any;
// One product variant the POS can sell, created once for both cases.
async function fixtureVariant() {
  if (fixture) return fixture;
  const category = await db.category.findFirstOrThrow({
    where: { archivedAt: null },
  });
  const product = await db.product.create({
    data: {
      nameAr: "فستان بناتي شيفون",
      sku: "STORE-FLOW-1",
      categoryId: category.id,
      createdBy: owner.user.id,
      status: "ACTIVE",
    },
  });
  fixture = await db.productVariant.create({
    data: {
      productId: product.id,
      sku: "STORE-FLOW-1-6Y",
      barcode: "200000000001",
      options: { "المقاس": "6 سنوات" },
      price: "350.00",
      cost: "100.00",
    },
  });
  return fixture;
}

beforeAll(async () => {
  const pgPort = await availablePort();
  await mkdir(".test-data", { recursive: true });
  const directory = await mkdtemp(resolve(".test-data/pg-store-order-"));
  pg = new EmbeddedPostgres({
    databaseDir: directory,
    user: "az_test",
    password,
    port: pgPort,
    persistent: false,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    postgresFlags: ["-h", "127.0.0.1"],
  });
  await pg.initialise();
  await pg.start();
  pgStarted = true;
  await pg.createDatabase("az_test");
  process.env.DATABASE_URL = `postgresql://az_test:${password}@127.0.0.1:${pgPort}/az_test`;
  process.env.APP_ORIGIN = origin;
  process.env.NODE_ENV = "test";
  execFileSync(
    process.execPath,
    [
      "node_modules/prisma/build/index.js",
      "migrate",
      "deploy",
      "--schema",
      "apps/api/prisma/schema.prisma",
    ],
    { env: process.env, stdio: "pipe" },
  );
  execFileSync(
    process.execPath,
    ["--import", "tsx", "apps/api/prisma/initialize.ts"],
    {
      env: {
        ...process.env,
        INITIAL_OWNER_EMAIL: "owner@example.test",
        INITIAL_OWNER_PASSWORD: password,
      },
      stdio: "pipe",
    },
  );
  app = (await import("../apps/api/src/app.js")).default;
  db = (await import("../apps/api/src/lib/db.js")).db;
  owner = await login("owner@example.test");
  location = await db.stockLocation.findFirstOrThrow();
  register = await db.register.findFirstOrThrow();
  shift = await db.cashShift.create({
    data: { registerId: register.id, userId: owner.user.id, openingCash: 500 },
  });
  // The store sells from the register's warehouse plus a second one.
  branch = await db.branch.findFirstOrThrow();
  second = await db.stockLocation.create({
    data: { name: "مخزن أكتوبر", branchId: branch.id },
  });
  await db.storeSettings.upsert({
    where: { id: "default" },
    create: { id: "default", storeLocationIds: [location.id, second.id] },
    update: { storeLocationIds: [location.id, second.id] },
  });
}, 180000);

afterAll(async () => {
  await db?.$disconnect();
  if (pgStarted) await pg.stop();
}, 180000);

describe.sequential("store order convert and refund", () => {
  it("converts to a sale, leaves stock, and refunds on cancel", async () => {
    const variant = await fixtureVariant();
    await db.stockBalance.upsert({
      where: {
        variantId_locationId: {
          variantId: variant.id,
          locationId: location.id,
        },
      },
      create: {
        variantId: variant.id,
        locationId: location.id,
        quantity: 10,
        averageCost: 100,
      },
      update: { quantity: 10 },
    });
    // The checkout draws from FIFO batches, so the balance needs matching layers.
    await db.stockBatch.create({
      data: {
        variantId: variant.id,
        locationId: location.id,
        quantity: 10,
        remaining: 10,
        unitCost: "100.00",
        reference: "STORE-FLOW-OPENING",
        type: "PURCHASE",
      },
    });
    const before = await stockAt(variant.id);
    expect(before).toBe(10);

    const order = await makeOrder(variant, 2, "1.00");

    // The invoice is priced from the POS list; a different subtotal needs confirmation.
    const mismatch = await post(owner, `/store/orders/${order.id}/convert`, {
      shiftId: shift.id,
    });
    expect(mismatch.status).toBe(409);
    expect(mismatch.body.error.code).toBe("PRICE_MISMATCH");

    const converted = await post(owner, `/store/orders/${order.id}/convert`, {
      shiftId: shift.id,
      acceptPosPrices: true,
    });
    expect(converted.status).toBe(201);
    expect(converted.body.data.saleId).toBeTruthy();

    const saleId = converted.body.data.saleId as string;
    const sale = await db.sale.findUniqueOrThrow({
      where: { id: saleId },
      include: { items: true, payments: true },
    });
    expect(sale.shiftId).toBe(shift.id);
    expect(sale.items).toHaveLength(1);
    expect(sale.items[0].quantity).toBe(2);
    expect(sale.payments[0].method).toBe("CARD");
    expect(await stockAt(variant.id)).toBe(before - 2);

    // A second conversion is refused.
    const again = await post(owner, `/store/orders/${order.id}/convert`, {
      shiftId: shift.id,
      acceptPosPrices: true,
    });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("ALREADY_CONVERTED");

    // Cancelling a converted order returns the stock through a refund.
    const noShift = await post(owner, `/store/orders/${order.id}/cancel`, {
      reason: "العميلة غيرت رأيها",
    });
    expect(noShift.status).toBe(400);
    expect(noShift.body.error.code).toBe("SHIFT_REQUIRED");

    const cancelled = await post(owner, `/store/orders/${order.id}/cancel`, {
      reason: "العميلة غيرت رأيها",
      shiftId: shift.id,
    });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.stockReturned).toBe(true);
    expect(cancelled.body.data.status).toBe("CANCELLED");
    expect(await stockAt(variant.id)).toBe(before);

    const returned = await db.saleItem.findMany({ where: { saleId } });
    expect(returned.every((i) => i.returned === i.quantity)).toBe(true);
  }, 120000);

  it("fulfils from the chosen store warehouse and refuses other ones", async () => {
    const variant = await fixtureVariant();
    await db.stockBalance.upsert({
      where: {
        variantId_locationId: {
          variantId: variant.id,
          locationId: second.id,
        },
      },
      create: {
        variantId: variant.id,
        locationId: second.id,
        quantity: 4,
        averageCost: 100,
      },
      update: { quantity: 4 },
    });
    await db.stockBatch.create({
      data: {
        variantId: variant.id,
        locationId: second.id,
        quantity: 4,
        remaining: 4,
        unitCost: "100.00",
        reference: "STORE-FLOW-OCTOBER",
        type: "PURCHASE",
      },
    });
    const mainBefore = await stockAt(variant.id);
    const order = await makeOrder(variant, 1, "1.00");

    const outside = await post(owner, `/store/orders/${order.id}/convert`, {
      shiftId: shift.id,
      acceptPosPrices: true,
      storeLocationId: "99999999-9999-4999-8999-999999999999",
    });
    expect(outside.status).toBe(409);
    expect(outside.body.error.code).toBe("STORE_WAREHOUSE_INVALID");

    const converted = await post(owner, `/store/orders/${order.id}/convert`, {
      shiftId: shift.id,
      acceptPosPrices: true,
      storeLocationId: second.id,
    });
    expect(converted.status).toBe(201);
    const secondBalance = await db.stockBalance.findUniqueOrThrow({
      where: {
        variantId_locationId: { variantId: variant.id, locationId: second.id },
      },
    });
    expect(secondBalance.quantity).toBe(3);
    expect(await stockAt(variant.id)).toBe(mainBefore);
  }, 120000);

  it("refuses a shift that is not on one of the store warehouses", async () => {
    const other = await db.stockLocation.create({
      data: { name: "مخزن تاني", branchId: branch.id },
    });
    const otherRegister = await db.register.create({
      data: { name: "كاشير المخزن التاني", branchId: branch.id, locationId: other.id },
    });
    // One open shift per user: close the main one before opening this one.
    await db.cashShift.update({
      where: { id: shift.id },
      data: { closedAt: new Date() },
    });
    const otherShift = await db.cashShift.create({
      data: { registerId: otherRegister.id, userId: owner.user.id, openingCash: 100 },
    });
    const variant = await fixtureVariant();
    const order = await makeOrder(variant, 1, "1.00");
    const res = await post(owner, `/store/orders/${order.id}/convert`, {
      shiftId: otherShift.id,
      acceptPosPrices: true,
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("STORE_WAREHOUSE_MISMATCH");
  }, 120000);

  it("cancels an unconverted order without touching stock", async () => {
    const variant = await fixtureVariant();
    const before = await stockAt(variant.id);
    const order = await makeOrder(variant, 1, "1.00");
    const res = await post(owner, `/store/orders/${order.id}/cancel`, {
      reason: "طلب مكرر",
    });
    expect(res.status).toBe(200);
    expect(res.body.stockReturned).toBe(false);
    expect(res.body.data.status).toBe("CANCELLED");
    expect(await stockAt(variant.id)).toBe(before);
  }, 120000);
});
