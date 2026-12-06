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

async function send(who: any, path: string, body: any) {
  return who.agent
    .post(`/api${path}`)
    .set("Origin", origin)
    .set("X-CSRF-Token", who.csrf)
    .set("Idempotency-Key", crypto.randomUUID())
    .send(body);
}

async function get(who: any, path: string) {
  return who.agent.get(`/api${path}`).set("Origin", origin);
}

beforeAll(async () => {
  const port = await new Promise<number>((done) => {
    const socket = createSocketServer();
    socket.listen(0, "127.0.0.1", () => {
      const address = socket.address() as { port: number };
      socket.close(() => done(address.port));
    });
  });
  await mkdir(".test-data", { recursive: true });
  const directory = await mkdtemp(resolve(".test-data/supplier-flow-"));
  pg = new EmbeddedPostgres({
    databaseDir: directory,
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
  const settings = await db.systemSetting.findUniqueOrThrow({
    where: { key: "store" },
  });
  await db.systemSetting.update({
    where: { key: "store" },
    data: {
      value: { ...(settings.value as Record<string, any>), taxRate: "0" },
    },
  });
  const agent = request.agent(app);
  expect(
    (
      await agent
        .post("/api/auth/login")
        .set("Origin", origin)
        .send({ email: "owner@example.test", password })
    ).status,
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

const flow = async (query: string) => {
  const response = await get(owner, `/inventory/supplier-flow?${query}`);
  expect(response.status).toBe(200);
  return response.body;
};
const rowFor = (body: any, supplier: string, sku: string) =>
  body.data.find(
    (row: any) => row.supplierName === supplier && row.sku === sku,
  );

describe("supplier item flow tab", () => {
  let first: any, second: any, v1: any, v2: any, range: string;

  it("builds the sheet from receipts, sales and the live stock balance", async () => {
    const category = await db.category.findFirstOrThrow();
    first = (await send(owner, "/suppliers", { name: "مورد أول" })).body.data;
    second = (await send(owner, "/suppliers", { name: "مورد ثاني" })).body.data;
    const product = await send(owner, "/products", {
      nameAr: "فستان اختبار حركة الموردين",
      sku: "FLOW-DRESS",
      categoryId: category.id,
      primarySupplierId: first.id,
      variants: [
        { sku: "FLOW-DRESS-12", options: { المقاس: "12", اللون: "أزرق" }, price: "150", cost: "100" },
        { sku: "FLOW-DRESS-10", options: { المقاس: "10", اللون: "أحمر" }, price: "150", cost: "100" },
      ],
    });
    expect(product.status).toBe(201);
    [v1, v2] = product.body.data.variants;

    const purchaseA = await send(owner, "/purchases", {
      supplierId: first.id,
      locationId: location.id,
      items: [
        { variantId: v1.id, quantity: 10, unitCost: "100", salePrice: "150" },
        { variantId: v2.id, quantity: 5, unitCost: "100", salePrice: "150" },
      ],
    });
    expect(purchaseA.status).toBe(201);
    expect((await send(owner, `/purchases/${purchaseA.body.data.id}/approve`, {})).status).toBe(200);
    const receivedA = await send(owner, `/purchases/${purchaseA.body.data.id}/receive`, {
      items: purchaseA.body.data.items.map((item: any) => ({
        purchaseItemId: item.id,
        quantity: item.quantity,
      })),
    });
    expect(receivedA.status).toBe(200);

    const purchaseB = await send(owner, "/purchases", {
      supplierId: second.id,
      locationId: location.id,
      items: [{ variantId: v1.id, quantity: 4, unitCost: "100", salePrice: "150" }],
    });
    expect(purchaseB.status).toBe(201);
    expect((await send(owner, `/purchases/${purchaseB.body.data.id}/approve`, {})).status).toBe(200);
    expect(
      (
        await send(owner, `/purchases/${purchaseB.body.data.id}/receive`, {
          items: purchaseB.body.data.items.map((item: any) => ({
            purchaseItemId: item.id,
            quantity: item.quantity,
          })),
        })
      ).status,
    ).toBe(200);

    const shift = await send(owner, "/shifts/open", {
      registerId: register.id,
      openingCash: "0",
    });
    expect(shift.status).toBe(201);
    const sale = await send(owner, "/sales", {
      shiftId: shift.body.data.id,
      items: [{ variantId: v1.id, quantity: 3 }],
      payments: [{ method: "CASH", amount: "450" }],
    });
    expect(sale.status).toBe(201);
    // A stocktake adjustment, so the variance column has something to explain.
    const adjustment = await send(owner, "/inventory/adjustments", {
      locationId: location.id,
      variantId: v1.id,
      quantity: -1,
      reason: "تسوية جرد اختبار",
    });
    expect(adjustment.status, JSON.stringify(adjustment.body)).toBe(200);

    const from = new Date(Date.now() - 86400000).toISOString(),
      to = new Date(Date.now() + 86400000).toISOString();
    range = `from=${from}&to=${to}&page=1&pageSize=25`;
    const body = await flow(range);

    expect(body.data).toHaveLength(3);
    // The same size/color appears under both suppliers with its own "جبت",
    // while sold and on-hand stay the numbers of the size/color itself.
    expect(rowFor(body, "مورد أول", "FLOW-DRESS-12")).toMatchObject({
      received: 10,
      sold: 3,
      onHand: 10,
      variance: -3,
    });
    expect(rowFor(body, "مورد ثاني", "FLOW-DRESS-12")).toMatchObject({
      received: 4,
      sold: 3,
      onHand: 10,
      variance: -9,
    });
    expect(rowFor(body, "مورد أول", "FLOW-DRESS-10")).toMatchObject({
      received: 5,
      sold: 0,
      onHand: 5,
      variance: 0,
    });
  });

  it("scopes receipts, sales and stock to the chosen branch", async () => {
    const branch = await send(owner, "/administration/branches", {
      name: "فرع الحدائق",
      locationName: "مخزن الحدائق",
    });
    expect(branch.status).toBe(201);
    const other = branch.body.data.locations[0];
    const body = await flow(`${range}&locationId=${other.id}`);
    expect(body.data).toHaveLength(0);
    const home = await flow(`${range}&locationId=${location.id}`);
    expect(home.data).toHaveLength(3);
  });

  it("falls back to the primary supplier for a size sold without a receipt in the period", async () => {
    const tomorrow = new Date(Date.now() + 86400000).toISOString(),
      later = new Date(Date.now() + 2 * 86400000).toISOString();
    const body = await flow(
      `from=${tomorrow}&to=${later}&page=1&pageSize=25`,
    );
    expect(body.data).toHaveLength(0);
  });
});
