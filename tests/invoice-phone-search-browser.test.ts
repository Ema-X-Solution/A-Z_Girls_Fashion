import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  chromium,
  expect as ui,
  type Browser,
  type BrowserContext,
} from "@playwright/test";
import EmbeddedPostgres from "embedded-postgres";
import { preview, type PreviewServer } from "vite";
import { resolve } from "node:path";
import { mkdir, mkdtemp } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createServer } from "node:net";
import { randomBytes } from "node:crypto";
import type { Server } from "node:http";
let pg: EmbeddedPostgres, db: any, api: Server, web: PreviewServer, browser: Browser;
let context: BrowserContext, csrf: string;
let saraInvoice: any;
const webOrigin = "http://127.0.0.1:5173",
  apiOrigin = "http://127.0.0.1:3001",
  password = randomBytes(24).toString("hex");
const shots = "test-results/invoice-phone-search";
beforeAll(async () => {
  const port = await new Promise<number>((done) => {
    const s = createServer();
    s.listen(0, "127.0.0.1", () => {
      const p = (s.address() as any).port;
      s.close(() => done(p));
    });
  });
  await mkdir(".test-data", { recursive: true });
  await mkdir(shots, { recursive: true });
  pg = new EmbeddedPostgres({
    databaseDir: await mkdtemp(resolve(".test-data/phone-search-ui-pg-")),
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
  process.env.APP_ORIGIN = webOrigin;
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
        name: "A&Z Girls Fashion",
        taxRate: "0",
        taxMode: "EXCLUSIVE",
      },
    },
  });
  api = app.listen(3001, "127.0.0.1");
  web = await preview({
    root: resolve("apps/web"),
    preview: { host: "127.0.0.1", port: 5173, strictPort: true },
  });
  browser = await chromium.launch({
    ...(process.env.BROWSER_CHANNEL
      ? { channel: process.env.BROWSER_CHANNEL }
      : { executablePath: "/usr/bin/google-chrome" }),
    headless: true,
  });
  context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const login = await context.request.post(`${apiOrigin}/api/auth/login`, {
    headers: { Origin: webOrigin },
    data: { email: "owner@example.test", password },
  });
  expect(login.status()).toBe(200);
  csrf = (await (await context.request.get(`${apiOrigin}/api/auth/me`)).json())
    .data.csrf;
  const call = async (method: "post", path: string, body: unknown) => {
    const res = await context.request[method](`${apiOrigin}/api${path}`, {
      headers: {
        Origin: webOrigin,
        "X-CSRF-Token": csrf,
        "Idempotency-Key": crypto.randomUUID(),
      },
      data: body,
    });
    expect(res.status(), `${path} ${JSON.stringify(body)}`).toBeLessThan(400);
    return (await res.json()).data;
  };
  const location = await db.stockLocation.findFirstOrThrow();
  const register = await db.register.findFirstOrThrow();
  const category = await db.category.create({ data: { name: "فساتين" } });
  const product = await call("post", "/products", {
    nameAr: "فستان سواريه",
    sku: "DRESS-SEARCH-1",
    categoryId: category.id,
    variants: [{ sku: "DRESS-SEARCH-V1", price: "1200", cost: "700" }],
  });
  const variant = product.variants[0];
  const supplier = await call("post", "/suppliers", { name: "مورد القاهرة" });
  const purchase = await call("post", "/purchases", {
    supplierId: supplier.id,
    locationId: location.id,
    items: [
      { variantId: variant.id, quantity: 10, unitCost: "700", salePrice: "1200" },
    ],
  });
  await call("post", `/purchases/${purchase.id}/approve`, {});
  await call("post", `/purchases/${purchase.id}/receive`, {
    items: [{ purchaseItemId: purchase.items[0].id, quantity: 10 }],
  });
  const shift = await call("post", "/shifts/open", {
    registerId: register.id,
    openingCash: "0",
  });
  const sara = await call("post", "/customers", {
    name: "سارة أحمد",
    phone: "01069017890",
  });
  await call("post", "/customers", { name: "نادية سمير", phone: "01170000054" });
  const sell = () =>
    call("post", "/sales", {
      shiftId: shift.id,
      customerId: sara.id,
      requireCustomer: true,
      items: [{ variantId: variant.id, quantity: 1 }],
      payments: [{ method: "CASH", amount: "1200" }],
    });
  await sell();
  saraInvoice = await sell();
}, 300000);
afterAll(async () => {
  await browser?.close();
  if (web) await new Promise<void>((done) => web.httpServer.close(() => done()));
  if (api) await new Promise<void>((done) => api.close(() => done()));
  await db?.$disconnect();
  await pg?.stop();
}, 300000);
describe("invoice search by customer phone in the browser", () => {
  it("finds the customer's invoices from his phone and shows who they belong to", async () => {
    const page = await context.newPage();
    await page.goto(`${webOrigin}/admin/sales`);
    const search = page.getByPlaceholder(
      "ابحث برقم الفاتورة، باركود المنتج، أو رقم تليفون العميل...",
    );
    await search.fill("01069017890");
    const rows = page.locator("tbody tr");
    await ui(rows).toHaveCount(2);
    await ui(page.getByTestId("sale-row-customer").first()).toContainText(
      "سارة أحمد",
    );
    await ui(page.getByTestId("sale-row-customer").first()).toContainText(
      "+201069017890",
    );
    await page.screenshot({ path: `${shots}/1-sales-phone-search.png` });
    // The same phone written the way a cashier hears it.
    await search.fill("+20 10 69017890");
    await ui(rows).toHaveCount(2);
    await search.fill("01170000054");
    await ui(rows).toHaveCount(0);
    await page.close();
  }, 120000);
  it("returns an item from the invoice opened in the modal", async () => {
    const page = await context.newPage();
    await page.goto(`${webOrigin}/admin/sales`);
    await page
      .getByPlaceholder(/ابحث برقم الفاتورة/)
      .fill(saraInvoice.receiptNumber);
    await page.locator("tbody tr").first().click();
    const invoice = page.getByRole("dialog").first();
    await ui(invoice).toBeVisible();
    await invoice.getByRole("button", { name: "إرجاع منتجات" }).click();
    const form = page.getByRole("dialog").filter({ hasText: "مرتجع مبيعات" });
    await ui(form).toBeVisible();
    await form.locator("input[type=number]").first().fill("1");
    await form.locator("textarea[name=reason]").fill("المقاس صغير");
    await form.getByRole("button", { name: "اعتماد المرتجع" }).click();
    await ui(
      page.getByRole("dialog").filter({ hasText: "إيصال المرتجع" }),
    ).toBeVisible();
    await page.screenshot({ path: `${shots}/3-return-from-invoice.png` });
    await page.close();
  }, 120000);
  it("opens the invoice itself from the customer page so a return starts there", async () => {
    const page = await context.newPage();
    await page.goto(`${webOrigin}/admin/customers`);
    await page
      .getByPlaceholder("ابحث بالاسم أو رقم الهاتف")
      .fill("01069017890");
    const history = page.getByRole("button", { name: "سجل العميل" }).first();
    await history.click();
    const modal = page.getByRole("dialog");
    await ui(modal).toBeVisible();
    const invoiceRow = modal
      .locator("tbody tr")
      .filter({ hasText: saraInvoice.receiptNumber });
    await invoiceRow.click();
    await ui(
      page.getByRole("dialog").filter({ hasText: saraInvoice.receiptNumber }),
    ).toBeVisible();
    await ui(
      page.getByRole("dialog").filter({ hasText: "A&Z Girls Fashion" }),
    ).toBeVisible();
    await page.screenshot({ path: `${shots}/2-customer-invoice-open.png` });
    await page.close();
  }, 120000);
});
