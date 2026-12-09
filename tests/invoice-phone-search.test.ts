import { beforeAll, afterAll, describe, it, expect } from "vitest";
import EmbeddedPostgres from "embedded-postgres";
import { mkdtemp, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createServer } from "node:net";
import request from "supertest";
let pg: EmbeddedPostgres, db: any, agent: any, csrf: string;
let shift: any, variant: any, barcode: string;
const origin = "http://localhost:5173",
  password = randomBytes(24).toString("hex");
beforeAll(async () => {
  const port = await new Promise<number>((done) => {
    const s = createServer();
    s.listen(0, "127.0.0.1", () => {
      const p = (s.address() as any).port;
      s.close(() => done(p));
    });
  });
  await mkdir(".test-data", { recursive: true });
  pg = new EmbeddedPostgres({
    databaseDir: await mkdtemp(resolve(".test-data/phone-search-pg-")),
    user: "az_test",
    password,
    port,
    persistent: false,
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
  const app = (await import("../apps/api/src/app.js")).default;
  db = (await import("../apps/api/src/lib/db.js")).db;
  const settings = await db.systemSetting.findUniqueOrThrow({
    where: { key: "store" },
  });
  await db.systemSetting.update({
    where: { key: "store" },
    data: {
      value: {
        ...(settings.value as Record<string, any>),
        taxRate: "0",
        taxMode: "EXCLUSIVE",
      },
    },
  });
  agent = request.agent(app);
  expect(
    (
      await agent
        .post("/api/auth/login")
        .set("Origin", origin)
        .send({ email: "owner@example.test", password })
    ).status,
  ).toBe(200);
  csrf = (await agent.get("/api/auth/me")).body.data.csrf;
  const location = await db.stockLocation.findFirstOrThrow();
  const register = await db.register.findFirstOrThrow();
  const category = await db.category.create({ data: { name: "ملابس" } });
  const product = (
    await send("post", "/products", {
      nameAr: "فستان اختبار",
      sku: "PHONE-SEARCH-1",
      categoryId: category.id,
      variants: [{ sku: "PHONE-SEARCH-V1", price: "200", cost: "100" }],
    })
  ).body.data;
  variant = product.variants[0];
  barcode = variant.barcode;
  const supplier = (await send("post", "/suppliers", { name: "مورد" })).body
    .data;
  const purchaseResponse = await send("post", "/purchases", {
    supplierId: supplier.id,
    locationId: location.id,
    items: [
      { variantId: variant.id, quantity: 10, unitCost: "100", salePrice: "200" },
    ],
  });
  const purchase = purchaseResponse.body.data;
  if (!purchase) throw new Error(`purchase failed: ${purchaseResponse.status} ${JSON.stringify(purchaseResponse.body)}`);
  await send("post", `/purchases/${purchase.id}/approve`, {});
  expect(
    (
      await send("post", `/purchases/${purchase.id}/receive`, {
        items: [{ purchaseItemId: purchase.items[0].id, quantity: 10 }],
      })
    ).status,
  ).toBe(200);
  shift = (
    await send("post", "/shifts/open", {
      registerId: register.id,
      openingCash: "0",
    })
  ).body.data;
}, 240000);
afterAll(async () => {
  await db?.$disconnect();
  await pg?.stop();
}, 240000);
const send = (method: "post" | "patch", path: string, body: any) =>
  agent[method](`/api${path}`)
    .set("Origin", origin)
    .set("X-CSRF-Token", csrf)
    .set("Idempotency-Key", crypto.randomUUID())
    .send(body);
const customer = async (name: string, phone: string) =>
  (await send("post", "/customers", { name, phone })).body.data;
const sell = async (customerId: string) => {
  const r = await send("post", "/sales", {
    shiftId: shift.id,
    customerId,
    requireCustomer: true,
    items: [{ variantId: variant.id, quantity: 1 }],
    payments: [{ method: "CASH", amount: "200" }],
  });
  expect(r.status).toBe(201);
  return r.body.data;
};
const search = async (value: string) => {
  const r = await agent.get(
    `/api/sales?number=${encodeURIComponent(value)}&pageSize=50`,
  );
  expect(r.status).toBe(200);
  return r.body.data as any[];
};
describe.sequential("invoice search by customer phone", () => {
  let sara: any, nadia: any, saraInvoice: any, saraSecond: any, nadiaInvoice: any;
  it("records the phone on the invoice through its customer", async () => {
    sara = await customer("سارة", "01069017890");
    nadia = await customer("نادية", "01170000054");
    expect(sara.phone).toBe("+201069017890");
    saraInvoice = await sell(sara.id);
    saraSecond = await sell(sara.id);
    nadiaInvoice = await sell(nadia.id);
    expect(saraInvoice.customerId).toBe(sara.id);
    const stored = await db.sale.findUniqueOrThrow({
      where: { id: saraInvoice.id },
    });
    expect(stored.customerId).toBe(sara.id);
    expect(stored.receiptSnapshot.customer.phone).toBe("+201069017890");
  });
  it("finds the customer's invoices from every way a phone is written", async () => {
    for (const value of [
      "01069017890",
      "0106 901 7890",
      "+20 10 69017890",
      "+201069017890",
      "00201069017890",
      "201069017890",
      "٠١٠٦٩٠١٧٨٩٠",
      "69017890",
      "1069017890",
    ]) {
      const rows = await search(value);
      expect(rows.map((r) => r.id).sort()).toEqual(
        [saraInvoice.id, saraSecond.id].sort(),
      );
      expect(rows[0].customer).toEqual({ name: "سارة", phone: "+201069017890" });
    }
  });
  it("keeps other customers apart and returns nothing for an unknown phone", async () => {
    const other = await search("01170000054");
    expect(other.map((r) => r.id)).toEqual([nadiaInvoice.id]);
    expect(await search("01000000000")).toEqual([]);
    expect(await search("01555555555")).toEqual([]);
  });
  it("still searches by receipt number, invoice number, barcode and SKU", async () => {
    for (const value of [
      saraInvoice.receiptNumber,
      String(saraInvoice.number),
      barcode,
      "PHONE-SEARCH-V1",
    ]) {
      const rows = await search(value);
      expect(rows.map((r) => r.id)).toContain(saraInvoice.id);
    }
    expect((await search(saraInvoice.receiptNumber)).length).toBe(1);
  });
  it("leaves short digit runs alone", async () => {
    // Five digits stay an invoice-number/barcode search, not a phone search.
    const short = "17890";
    if (!barcode.includes(short)) expect(await search(short)).toEqual([]);
  });
  it("follows the customer's phone when it is corrected", async () => {
    const patched = await send("patch", `/customers/${nadia.id}`, {
      name: "نادية",
      phone: "01234567890",
      email: null,
      address: "",
      notes: "",
    });
    if (patched.status !== 200)
      throw new Error(`patch failed: ${JSON.stringify(patched.body)}`);
    expect(await search("01170000054")).toEqual([]);
    expect((await search("01234567890")).map((r) => r.id)).toEqual([
      nadiaInvoice.id,
    ]);
    // The receipt keeps the phone it was printed with.
    const stored = await db.sale.findUniqueOrThrow({
      where: { id: nadiaInvoice.id },
    });
    expect(stored.receiptSnapshot.customer.phone).toBe("+201170000054");
  });
});
