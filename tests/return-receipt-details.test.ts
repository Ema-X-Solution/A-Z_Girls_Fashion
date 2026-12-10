import { beforeAll, afterAll, describe, it, expect } from "vitest";
import EmbeddedPostgres from "embedded-postgres";
import { mkdtemp, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import request from "supertest";
import type { Express } from "express";
import type { PrismaClient } from "@prisma/client";
import { chromium, expect as ui } from "@playwright/test";
import { preview, type PreviewServer } from "vite";
import { createServer as createSocketServer } from "node:net";

const origin = "http://localhost:5173",
  password = randomBytes(24).toString("hex");
const v: Record<string, string> = {};
let pg: EmbeddedPostgres,
  db: PrismaClient,
  app: Express,
  owner: any,
  cashierA: any,
  register: any,
  shift: any;
let pgStarted = false;
let pgPort = 55461;

async function login(email: string) {
  const agent = request.agent(app);
  const r = await agent
    .post("/api/auth/login")
    .set("Origin", process.env.APP_ORIGIN ?? origin)
    .send({ email, password });
  expect(r.status).toBe(200);
  const me = await agent.get("/api/auth/me");
  return { agent, csrf: me.body.data.csrf, user: me.body.data };
}

async function send(who: any, path: string, body: any) {
  return who.agent
    .post(`/api${path}`)
    .set("Origin", process.env.APP_ORIGIN ?? origin)
    .set("X-CSRF-Token", who.csrf)
    .set("Idempotency-Key", randomBytes(12).toString("hex"))
    .send(body);
}

async function get(who: any, path: string) {
  return who.agent.get(`/api${path}`).set("Origin", process.env.APP_ORIGIN ?? origin);
}

async function resetQuota() {
  const { apiRateLimiter } = await import("../apps/api/src/app.js");
  apiRateLimiter.resetKey("127.0.0.1");
  apiRateLimiter.resetKey("::ffff:127.0.0.1");
}

beforeAll(async () => {
  pgPort = await new Promise<number>((resolvePort) => {
    const socket = createSocketServer();
    socket.listen(0, "127.0.0.1", () => {
      const address = socket.address() as { port: number };
      socket.close(() => resolvePort(address.port));
    });
  });
  await mkdir(".test-data", { recursive: true });
  const directory = await mkdtemp(resolve(".test-data/pg-"));
  pg = new EmbeddedPostgres({
    databaseDir: directory,
    user: "az_test",
    password,
    port: pgPort,
    persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    postgresFlags: ["-h", "127.0.0.1"],
    onLog: () => {},
    onError: () => {},
  });
  pg.stop = async () => {
    if (!pgStarted) return;
    const binaries = await import(
      `@embedded-postgres/${process.platform === "win32" ? "windows" : process.platform}-${process.arch}`
    );
    execFileSync(
      binaries.pg_ctl,
      ["-D", directory, "-m", "fast", "-w", "-t", "120", "stop"],
      { stdio: "pipe" },
    );
    pgStarted = false;
  };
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
  owner = await login("owner@example.test");
  register = await db.register.findFirstOrThrow();
  const location = await db.stockLocation.findFirstOrThrow(),
    category = await db.category.findFirstOrThrow(),
    roles = await db.role.findMany();
  const roleId = (name: string) => roles.find((r: any) => r.name === name)!.id,
    arabicCashier = roles.find((r: any) => r.name === "كاشير")!.id;
  const mk = async (name: string, email: string, roleIds: string[]) => {
    const r = await send(owner, "/users", { name, email, password, roleIds });
    expect(r.status).toBe(201);
  };
  await mk("Cashier A", "a@example.test", [roleId("CASHIER"), arabicCashier]);
  cashierA = await login("a@example.test");
  const opened = await send(cashierA, "/shifts/open", {
    registerId: register.id,
    openingCash: "0",
  });
  expect(opened.status).toBe(201);
  shift = opened.body.data;
  const product = await send(owner, "/products", {
    nameAr: "فاتورة كاشير",
    sku: "CC",
    categoryId: category.id,
    variants: [
      {
        sku: "CC-1000",
        price: "1000",
        options: { "المقاس": "L", "اللون": "كحلي" },
      },
      {
        sku: "CC-500",
        price: "500",
        options: { "المقاس": "M", "اللون": "أحمر" },
      },
      {
        sku: "CC-300",
        price: "300",
        options: { "المقاس": "S", "اللون": "أبيض" },
      },
    ],
  });
  expect(product.status).toBe(201);
  for (const variant of product.body.data.variants) {
    v[variant.sku] = variant.id;
    await send(owner, "/inventory/adjustments", {
      variantId: variant.id,
      locationId: location.id,
      quantity: 50,
      reason: "open",
      cost: "100",
    });
  }
}, 240000);

afterAll(async () => {
  await db?.$disconnect();
  if (pgStarted) await pg.stop();
}, 120000);

const sellToCustomer = async (
  customerId: string,
  skus: string[],
  total: string,
) => {
  const r = await send(owner, "/sales", {
    shiftId: shift.id,
    customerId,
    items: skus.map((s) => ({ variantId: v[s], quantity: 1 })),
    payments: [{ method: "CASH", amount: total }],
  });
  expect(r.status).toBe(201);
  return r.body.data;
};

describe.sequential("return receipt details", () => {
  it("gives the return a number and keeps its details on the invoice", async () => {
    await resetQuota();
    const customer = await send(owner, "/customers", {
      name: "منى عبد الله",
      phone: "01001234567",
    });
    expect(customer.status).toBe(201);
    const sale = await sellToCustomer(
      customer.body.data.id,
      ["CC-500", "CC-300"],
      "800",
    );
    const saleItemId = sale.items.find(
      (i: any) => i.variantId === v["CC-300"],
    ).id;
    const created = await send(owner, `/sales/${sale.id}/returns`, {
      shiftId: shift.id,
      reason: "المقاس ضيق",
      reasonType: "CHANGE_MIND",
      method: "CASH",
      items: [{ saleItemId, quantity: 1, sellable: true }],
    });
    expect(created.status).toBe(200);
    const doc = created.body.data;

    // A printable, scannable number instead of a uuid fragment.
    expect(doc.number).toMatch(/^\d+$/);
    // Whoever processed the return is part of the document.
    expect(doc.user?.name).toBe(owner.user.name);

    const detail = await get(owner, `/sales/${sale.id}`);
    expect(detail.status).toBe(200);
    const [returned] = detail.body.data.returns;
    expect(returned.number).toBe(doc.number);
    expect(returned.user?.name).toBe(owner.user.name);
    expect(returned.reason).toBe("المقاس ضيق");
    expect(returned.method).toBe("CASH");
    expect(returned.items).toHaveLength(1);
    expect(returned.items[0].saleItemId).toBe(saleItemId);
    expect(returned.items[0].quantity).toBe(1);
    expect(returned.items[0].amount).toBe("300");

    // Numbers keep increasing, so two returns are never confusable.
    const second = await send(owner, `/sales/${sale.id}/returns`, {
      shiftId: shift.id,
      reason: "لون مختلف",
      reasonType: "CHANGE_MIND",
      method: "CASH",
      items: [
        {
          saleItemId: sale.items.find((i: any) => i.variantId === v["CC-500"])
            .id,
          quantity: 1,
          sellable: true,
        },
      ],
    });
    expect(second.status).toBe(200);
    expect(Number(second.body.data.number)).toBeGreaterThan(Number(doc.number));
  }, 90000);
});

async function withApp(
  run: (stack: { url: string; page: import("@playwright/test").Page }) => Promise<void>,
) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((ready) => server.once("listening", ready));
  const web: PreviewServer = await preview({
    root: resolve("apps/web"),
    preview: {
      host: "127.0.0.1",
      port: 0,
      proxy: { "/api": `http://127.0.0.1:${(server.address() as any).port}` },
    },
  });
  const url = `http://127.0.0.1:${(web.httpServer.address() as any).port}`;
  const priorOrigin = process.env.APP_ORIGIN;
  process.env.APP_ORIGIN = url;
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER_EXECUTABLE ?? "/usr/bin/google-chrome",
    headless: true,
  });
  await mkdir("test-results/return-receipt", { recursive: true });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
    const signIn = await context.request.post(url + "/api/auth/login", {
      headers: { Origin: url },
      data: { email: "owner@example.test", password },
    });
    expect(signIn.status()).toBe(200);
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await run({ url, page });
    expect(errors).toEqual([]);
    await context.close();
  } finally {
    process.env.APP_ORIGIN = priorOrigin;
    await browser.close();
    await new Promise<void>((done) => web.httpServer.close(() => done()));
    await new Promise<void>((done) => server.close(() => done()));
  }
}

describe.sequential("return receipt on screen", () => {
  it("prints the return with its cashier, customer, reason and original invoice", async () => {
    await resetQuota();
    const customer = await send(owner, "/customers", {
      name: "هدى محمد",
      phone: "01009876543",
    });
    expect(customer.status).toBe(201);
    const sale = await sellToCustomer(
      customer.body.data.id,
      ["CC-500", "CC-300"],
      "800",
    );
    const created = await send(owner, `/sales/${sale.id}/returns`, {
      shiftId: shift.id,
      reason: "عيب في الخياطة",
      reasonType: "MANUFACTURING_DEFECT",
      method: "CASH",
      items: [
        {
          saleItemId: sale.items.find((i: any) => i.variantId === v["CC-300"])
            .id,
          quantity: 1,
          sellable: false,
        },
      ],
    });
    expect(created.status).toBe(200);
    const returnNumber = `RET-${created.body.data.number}`;

    await withApp(async ({ url, page }) => {
      await page.goto(url + "/admin/sales");
      const row = page
        .getByRole("row")
        .filter({ hasText: sale.receiptNumber })
        .first();
      await ui(row).toBeVisible();
      await row.getByRole("button", { name: "عرض الفاتورة" }).first().click();
      const dialog = page.getByRole("dialog");
      await ui(dialog).toBeVisible();

      // The invoice lists its returns and can reprint any of them.
      const section = dialog.getByTestId("invoice-returns");
      await ui(section).toBeVisible();
      await ui(section.getByText(returnNumber)).toBeVisible();
      await ui(section.getByText("عيب في الخياطة")).toBeVisible();
      await dialog.screenshot({
        path: "test-results/return-receipt/invoice-with-returns.png",
      });

      await section.getByRole("button", { name: "إعادة طباعة الإيصال" }).click();
      const receipt = page.getByRole("dialog").last();
      await ui(receipt.getByText("Return receipt", { exact: false })).toBeVisible();
      await ui(receipt.getByText(returnNumber, { exact: false })).toBeVisible();
      await ui(receipt.getByText("Cashier:", { exact: false })).toBeVisible();
      await ui(receipt.getByText("هدى محمد", { exact: false })).toBeVisible();
      await ui(receipt.getByText("عيب في الخياطة", { exact: false })).toBeVisible();
      await ui(receipt.getByText("Manufacturing defect", { exact: false })).toBeVisible();
      await ui(receipt.getByText("Original total: 800.00 EGP", { exact: false })).toBeVisible();
      await ui(receipt.getByText("Original price", { exact: false })).toBeVisible();
      await ui(receipt.getByText("Refunded", { exact: true })).toBeVisible();
      await receipt.screenshot({
        path: "test-results/return-receipt/return-receipt.png",
      });
    });
  }, 120000);
});

describe.sequential("exchange receipt on screen", () => {
  it("shows the returned piece and the new piece, with prices and options", async () => {
    await resetQuota();
    const customer = await send(owner, "/customers", {
      name: "سلمى فؤاد",
      phone: "01005551234",
    });
    expect(customer.status).toBe(201);
    const sale = await sellToCustomer(
      customer.body.data.id,
      ["CC-500", "CC-300"],
      "800",
    );

    await withApp(async ({ url, page }) => {
      await page.goto(url + "/admin/sales");
      const row = page
        .getByRole("row")
        .filter({ hasText: sale.receiptNumber })
        .first();
      await ui(row).toBeVisible();
      await row.getByRole("button", { name: "عرض الفاتورة" }).first().click();
      const dialog = page.getByRole("dialog");
      await ui(dialog).toBeVisible();
      await dialog.getByRole("button", { name: "استبدال منتجات" }).click();

      const exchange = page.getByRole("dialog").last();
      await ui(exchange).toBeVisible();
      const qty = exchange.getByLabel("كمية استبدال CC-300");
      await qty.fill("1");
      await exchange.getByLabel("سبب الاستبدال بالتفصيل").fill("مقاس غلط");
      const picker = exchange.getByRole("combobox", {
        name: "الصنف البديل 1",
      });
      await picker.click();
      await picker.fill("CC-1000");
      await exchange.getByRole("option", { name: /CC-1000/ }).first().click();
      await exchange.getByRole("button", { name: "اعتماد الاستبدال" }).click();

      const receipt = page.getByRole("dialog").last();
      await ui(receipt.getByText("Exchange receipt", { exact: false })).toBeVisible();
      await ui(receipt.getByText("Returned items", { exact: true })).toBeVisible();
      await ui(receipt.getByText("New items", { exact: true })).toBeVisible();
      await ui(receipt.getByText("أبيض / S", { exact: true })).toBeVisible();
      await ui(receipt.getByText("كحلي / L", { exact: true })).toBeVisible();
      await ui(receipt.getByText("Returned items value", { exact: false })).toBeVisible();
      await ui(receipt.getByText("New items value", { exact: false })).toBeVisible();
      await ui(receipt.getByText("Price difference collected", { exact: false })).toBeVisible();
      await receipt.screenshot({
        path: "test-results/return-receipt/exchange-receipt.png",
      });
    });
  }, 120000);
});
