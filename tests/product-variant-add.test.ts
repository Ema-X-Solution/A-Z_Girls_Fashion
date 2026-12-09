import { beforeAll, afterAll, describe, it, expect } from "vitest";
import EmbeddedPostgres from "embedded-postgres";
import { mkdtemp } from "node:fs/promises";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createServer } from "node:net";
import request from "supertest";

// POST /products/:id/variants is what the new "+ لون/مقاس" row in the product
// screen calls: it must generate the code and barcode, start the stock at zero
// and refuse a size/color the product already has.
let pg: EmbeddedPostgres, db: any, agent: any, csrf: string;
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
    databaseDir: await mkdtemp(resolve(".test-data/variant-add-pg-")),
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
  const app = (await import("../apps/api/src/app.js")).default;
  db = (await import("../apps/api/src/lib/db.js")).db;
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
}, 180000);

afterAll(async () => {
  await db?.$disconnect();
  await pg?.stop();
}, 180000);

const send = (method: "post" | "patch", path: string, body: any) =>
  agent[method](`/api${path}`).set("Origin", origin).set("X-CSRF-Token", csrf).send(body);

describe.sequential("add a size/color to an existing product", () => {
  it("creates the variant with a generated code and barcode, empty stock, and blocks duplicates", async () => {
    const cat = await send("post", "/categories", { name: "Variant cases" });
    const product = await send("post", "/products", {
      nameAr: "فستان بناتي",
      categoryId: cat.body.data.id,
      variants: [
        { price: "300.00", options: { المقاس: "M", اللون: "أحمر" }, minStock: 2 },
      ],
    });
    expect(product.status).toBe(201);
    const productId = product.body.data.id;
    const first = product.body.data.variants[0];

    const added = await send("post", `/products/${productId}/variants`, {
      options: { المقاس: "L", اللون: "أزرق" },
      price: "350.00",
      minStock: 3,
    });
    expect(added.status).toBe(201);
    expect(added.body.data).toMatchObject({
      minStock: 3,
      active: true,
      options: { المقاس: "L", اللون: "أزرق" },
    });
    expect(Number(added.body.data.price)).toBe(350);
    // Code and barcode come from the API on the product's own pattern.
    expect(added.body.data.sku).toMatch(/^VAR-/);
    expect(added.body.data.barcode).toMatch(/^\d{8,}$/);
    expect(added.body.data.sku).not.toBe(first.sku);
    expect(added.body.data.barcode).not.toBe(first.barcode);
    // Nothing was received, so the new size/color has no stock anywhere.
    const detail = await agent.get(`/api/products/${productId}`);
    expect(detail.body.data.variants).toHaveLength(2);
    const stored = detail.body.data.variants.find((v: any) => v.id === added.body.data.id);
    expect(stored.balances).toEqual([]);

    // The same size + color, typed with other letter forms or case, is a duplicate.
    for (const options of [
      { المقاس: "L", اللون: "أزرق" },
      { المقاس: "l", اللون: "ازرق" },
      { المقاس: " L ", اللون: "أزرق " },
      { size: "L", color: "أزرق" },
    ]) {
      const clash = await send("post", `/products/${productId}/variants`, {
        options,
        price: "350.00",
      });
      expect(clash.status).toBe(409);
      expect(clash.body.error.code).toBe("VARIANT_EXISTS");
      expect(clash.body.error.message).toContain("موجود");
    }
    // A different color on the same size is still a new variant.
    const third = await send("post", `/products/${productId}/variants`, {
      options: { المقاس: "L", اللون: "أخضر" },
      price: "355.50",
    });
    expect(third.status).toBe(201);
    expect((await agent.get(`/api/products/${productId}`)).body.data.variants).toHaveLength(3);

    // The screen sends no price for a new size/color: it is stored as 0 and set
    // later when the purchase invoice is received.
    const noPrice = await send("post", `/products/${productId}/variants`, {
      options: { المقاس: "S" },
    });
    expect(noPrice.status).toBe(201);
    expect(Number(noPrice.body.data.price)).toBe(0);
    expect(noPrice.body.data.sku).toMatch(/^VAR-/);
    // The old rows keep their prices and codes.
    const unchanged = (await agent.get(`/api/products/${productId}`)).body.data.variants.find(
      (v: any) => v.id === first.id,
    );
    expect(unchanged).toMatchObject({ sku: first.sku, barcode: first.barcode });
    expect(Number(unchanged.price)).toBe(300);

    // An unknown product is reported, not a database error.
    const missing = await send("post", `/products/${randomUUID()}/variants`, {
      options: { المقاس: "S" },
      price: "100.00",
    });
    expect(missing.status).toBe(404);
  });
});
