import { afterAll, beforeAll, it } from "vitest";
import EmbeddedPostgres from "embedded-postgres";
import { mkdtemp, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createServer as createSocketServer } from "node:net";
import request from "supertest";
import { chromium, expect as ui } from "@playwright/test";
import { preview, type PreviewServer } from "vite";

const password = randomBytes(24).toString("hex");
let pg: any, db: any, app: any, owner: any, location: any, register: any;
let web: PreviewServer, apiServer: any, browser: any, origin = "", apiPort = 0;

const freePort = () =>
  new Promise<number>((done) => {
    const s = createSocketServer();
    s.listen(0, "127.0.0.1", () => {
      const a = s.address() as any;
      s.close(() => done(a.port));
    });
  });

async function get(who: any, path: string) {
  return who.agent.get(`/api${path}`).set("Origin", origin);
}

async function send(who: any, path: string, body: any) {
  return who.agent
    .post(`/api${path}`)
    .set("Origin", origin)
    .set("X-CSRF-Token", who.csrf)
    .set("Idempotency-Key", crypto.randomUUID())
    .send(body);
}

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  apiPort = await freePort();
  // The API answers only its configured origin, so the web server comes first:
  // proxy the preview to the API port, then point APP_ORIGIN at the preview.
  web = await preview({
    root: resolve("apps/web"),
    preview: {
      host: "127.0.0.1",
      port: 0,
      proxy: { "/api": { target: `http://127.0.0.1:${apiPort}` } },
    },
  });
  origin = `http://127.0.0.1:${(web.httpServer.address() as any).port}`;
  process.env.APP_ORIGIN = origin;

  const port = await freePort();
  await mkdir(".test-data", { recursive: true });
  pg = new EmbeddedPostgres({
    databaseDir: await mkdtemp(resolve(".test-data/screens-")),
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
    data: { value: { ...(settings.value as any), taxRate: "0" } },
  });
  const agent = request.agent(app);
  const login = await agent
    .post("/api/auth/login")
    .set("Origin", origin)
    .send({ email: "owner@example.test", password });
  if (login.status !== 200) throw new Error(`login ${login.status} ${JSON.stringify(login.body)}`);
  const me = await agent.get("/api/auth/me");
  owner = { agent, csrf: me.body.data.csrf, user: me.body.data };
  location = await db.stockLocation.findFirstOrThrow();
  register = await db.register.findFirstOrThrow();

  const category = await db.category.findFirstOrThrow();
  const s1 = (await send(owner, "/suppliers", { name: "مورد القاهرة للملابس" })).body.data;
  const s2 = (await send(owner, "/suppliers", { name: "مورد الإسكندرية للأقمشة" })).body.data;
  const products = [
    {
      nameAr: "فستان بناتي صيفي قطن مطبوع بالورود",
      sku: "SCR-DRESS",
      supplier: s1.id,
      variants: [
        { sku: "SCR-DRESS-8", options: { المقاس: "8", اللون: "أزرق" } },
        { sku: "SCR-DRESS-10", options: { المقاس: "10", اللون: "وردي" } },
        { sku: "SCR-DRESS-12", options: { المقاس: "12", اللون: "أبيض" } },
      ],
    },
    {
      nameAr: "طقم بناتي قطعتين بأكمام طويلة",
      sku: "SCR-SET",
      supplier: s1.id,
      variants: [
        { sku: "SCR-SET-6", options: { المقاس: "6", اللون: "بيج" } },
        { sku: "SCR-SET-8", options: { المقاس: "8", اللون: "كحلي" } },
      ],
    },
    {
      nameAr: "جاكيت جينز بناتي",
      sku: "SCR-JACKET",
      supplier: s2.id,
      variants: [
        { sku: "SCR-JACKET-10", options: { المقاس: "10", اللون: "أزرق" } },
        { sku: "SCR-JACKET-12", options: { المقاس: "12", اللون: "أزرق" } },
      ],
    },
  ];
  const variants: any[] = [];
  for (const p of products) {
    const created = await send(owner, "/products", {
      nameAr: p.nameAr,
      sku: p.sku,
      categoryId: category.id,
      primarySupplierId: p.supplier,
      variants: p.variants.map((v) => ({ ...v, price: "650", cost: "300" })),
    });
    if (created.status !== 201) throw new Error(JSON.stringify(created.body));
    variants.push(...created.body.data.variants);
  }
  const buy = async (supplierId: string, lines: { variantId: string; quantity: number }[]) => {
    const purchase = await send(owner, "/purchases", {
      supplierId,
      locationId: location.id,
      items: lines.map((l) => ({ ...l, unitCost: "300", salePrice: "650" })),
    });
    if (purchase.status !== 201) throw new Error(JSON.stringify(purchase.body));
    await send(owner, `/purchases/${purchase.body.data.id}/approve`, {});
    const received = await send(owner, `/purchases/${purchase.body.data.id}/receive`, {
      items: purchase.body.data.items.map((i: any) => ({ purchaseItemId: i.id, quantity: i.quantity })),
    });
    if (received.status !== 200) throw new Error(JSON.stringify(received.body));
  };
  await buy(s1.id, [
    { variantId: variants[0].id, quantity: 12 },
    { variantId: variants[1].id, quantity: 9 },
    { variantId: variants[2].id, quantity: 6 },
    { variantId: variants[3].id, quantity: 10 },
    { variantId: variants[4].id, quantity: 8 },
  ]);
  await buy(s2.id, [
    { variantId: variants[5].id, quantity: 7 },
    { variantId: variants[6].id, quantity: 5 },
    { variantId: variants[0].id, quantity: 4 },
  ]);
  const shift = await send(owner, "/shifts/open", { registerId: register.id, openingCash: "0" });
  if (shift.status !== 201) throw new Error(JSON.stringify(shift.body));
  const sell = (variantId: string, quantity: number) =>
    send(owner, "/sales", {
      shiftId: shift.body.data.id,
      items: [{ variantId, quantity }],
      payments: [{ method: "CASH", amount: String(650 * quantity) }],
    });
  await sell(variants[0].id, 3);
  await sell(variants[1].id, 2);
  await sell(variants[3].id, 4);
  await sell(variants[5].id, 2);
  await send(owner, "/inventory/adjustments", {
    locationId: location.id,
    variantId: variants[2].id,
    quantity: -1,
    reason: "تالف أثناء العرض",
  });

  // One partial supplier return so the returns tab and the document have data.
  const purchaseList = await get(owner, "/purchases?page=1&pageSize=25");
  const receivedOrder = purchaseList.body.data
    .filter((order: any) => order.status === "RECEIVED")
    .sort((a: any, b: any) => (a.createdAt < b.createdAt ? -1 : 1))[0];
  const returnContext = await get(owner, `/purchases/${receivedOrder.id}/return-context`);
  const returnLine = returnContext.body.data.lines[0];
  const createdReturn = await send(owner, `/supplier-invoices/${returnContext.body.data.invoiceId}/returns`, {
    reason: "مقاسات مش مطلوبة من العميل",
    refund: "CREDIT",
    items: [{ receiptItemId: returnLine.receiptItemId, quantity: 2 }],
  });
  if (createdReturn.status !== 200) throw new Error(JSON.stringify(createdReturn.body));
  // The same-run check: the flow tab's "on hand" must equal the stock balances.
  const flowCheck = await get(owner, `/inventory/supplier-flow?from=${new Date(Date.now()-86400000).toISOString()}&to=${new Date(Date.now()+86400000).toISOString()}&page=1&pageSize=25`);
  const onHand = new Map(flowCheck.body.data.map((row: any) => [row.variantId, row.onHand]));
  for (const balance of await db.stockBalance.findMany({ select: { variantId: true, quantity: true } }))
    if (onHand.get(balance.variantId) !== balance.quantity)
      throw new Error(`flow onHand ${onHand.get(balance.variantId)} != stock balance ${balance.quantity} for ${balance.variantId}`);

  apiServer = app.listen(apiPort, "127.0.0.1");
  await new Promise<void>((done) => apiServer.once("listening", () => done()));
  browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", headless: true });
  await mkdir("test-results/supplier-flow-real", { recursive: true });
}, 240000);

afterAll(async () => {
  await browser?.close();
  await new Promise<void>((done) => (web ? web.httpServer.close(() => done()) : done()));
  await new Promise<void>((done) => (apiServer ? apiServer.close(() => done()) : done()));
  await db?.$disconnect();
  await pg?.stop();
}, 180000);

it("renders the flow tab, the return form and the return document against the real API", async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  await page.goto(`${origin}/admin/inventory`);
  await page.locator('input[type="email"]').fill("owner@example.test");
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForTimeout(2500);
  await page.goto(`${origin}/admin/inventory`);
  await page.getByRole("button", { name: "حركة الأصناف بالمورد" }).click({ timeout: 20000 });
  await ui(page.getByText("مورد القاهرة للملابس")).toBeVisible({ timeout: 25000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: "test-results/supplier-flow-real/desktop.png", fullPage: true });
  await page.getByRole("button", { name: /مورد الإسكندرية للأقمشة/ }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "test-results/supplier-flow-real/desktop-collapsed.png", fullPage: true });

  // Returns tab, the document, and the return form.
  await page.goto(`${origin}/admin/purchases`);
  await page.waitForTimeout(2500);
  await page.getByRole("button", { name: "مرتجعات المشتريات" }).click({ timeout: 10000 });
  await ui(page.getByText("مرتجع #1")).toBeVisible({ timeout: 20000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: "test-results/supplier-flow-real/returns-tab.png", fullPage: true });
  await page.getByText("مرتجع #1").click();
  await ui(page.getByText("رقم المستند")).toBeVisible({ timeout: 20000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: "test-results/supplier-flow-real/return-document.png", fullPage: false });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "أوامر الشراء" }).click();
  await page.getByRole("button", { name: "معاينة الفاتورة" }).first().click();
  await page.getByRole("button", { name: "مرتجع للمورد" }).click();
  await ui(page.getByText("المتاح للإرجاع")).toBeVisible({ timeout: 20000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: "test-results/supplier-flow-real/return-form.png", fullPage: false });
  await context.close();
}, 120000);
