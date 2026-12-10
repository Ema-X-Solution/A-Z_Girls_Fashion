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
  cashierB: any,
  supervisor: any,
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
  await mk("Cashier B", "b@example.test", [roleId("CASHIER"), arabicCashier]);
  const supervisorRole = await db.role.create({ data: { name: "Supervisor" } });
  for (const key of [
    "sales.view_all",
    "sales.view_own",
    "sales.change_cashier",
    "reports.sales",
    "cash.open_shift",
  ])
    await db.rolePermission.create({
      data: { roleId: supervisorRole.id, permissionKey: key },
    });
  await mk("Supervisor S", "s@example.test", [supervisorRole.id]);
  cashierA = await login("a@example.test");
  cashierB = await login("b@example.test");
  supervisor = await login("s@example.test");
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
      { sku: "CC-1000", price: "1000" },
      { sku: "CC-500", price: "500" },
      { sku: "CC-300", price: "300" },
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

const sell = async (who: any, cashier: any, skus: string[], total: string) => {
  const r = await send(who, "/sales", {
    shiftId: shift.id,
    ...(cashier ? { cashierId: cashier.user.id } : {}),
    items: skus.map((s) => ({ variantId: v[s], quantity: 1 })),
    payments: [{ method: "CASH", amount: total }],
  });
  expect(r.status).toBe(201);
  return r.body.data;
};

const cashierRows = async (who: any) => {
  const now = new Date();
  const from = new Date(now.getTime() - 2 * 86400000).toISOString();
  const to = new Date(now.getTime() + 86400000).toISOString();
  const r = await get(who, `/reports/detail/cashier?from=${from}&to=${to}`);
  expect(r.status).toBe(200);
  return r.body.data as Record<string, any>[];
};

describe.sequential("changing the cashier on an invoice", () => {
  it("moves the attribution, keeps the shift and records the change", async () => {
    await resetQuota();
    const sale = await sell(cashierA, cashierA, ["CC-1000"], "1000");

    // A cashier without the permission cannot do it.
    const denied = await send(cashierB, `/sales/${sale.id}/cashier`, {
      cashierId: cashierB.user.id,
    });
    expect(denied.status).toBe(403);

    // Someone who is not an assigned cashier is not a valid target.
    const invalid = await send(owner, `/sales/${sale.id}/cashier`, {
      cashierId: supervisor.user.id,
    });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("CASHIER_INVALID");

    const changed = await send(owner, `/sales/${sale.id}/cashier`, {
      cashierId: cashierB.user.id,
    });
    expect(changed.status).toBe(200);
    expect(changed.body.data.cashier.id).toBe(cashierB.user.id);
    expect(changed.body.data.previousCashier.id).toBe(cashierA.user.id);

    const stored = await db.sale.findUniqueOrThrow({
      where: { id: sale.id },
    });
    expect(stored.userId).toBe(cashierB.user.id);
    // The drawer the money landed in never moves with the name.
    expect(stored.shiftId).toBe(shift.id);
    // The posted receipt snapshot stays exactly as printed.
    expect(
      (stored.receiptSnapshot as Record<string, any>).cashierName,
    ).toBe("Cashier A");

    const entry = await db.auditLog.findFirst({
      where: { action: "CASHIER_CHANGE", reference: sale.id },
      orderBy: { createdAt: "desc" },
    });
    expect(entry).toBeTruthy();
    expect((entry!.details as any).from.id).toBe(cashierA.user.id);
    expect((entry!.details as any).to.id).toBe(cashierB.user.id);
    expect(entry!.userId).toBe(owner.user.id);

    // Reports and commission read Sale.userId, so they follow the new cashier.
    const rows = await cashierRows(owner);
    const rowB = rows.find((r) => String(r.label).startsWith("Cashier B ["));
    const rowA = rows.find((r) => String(r.label).startsWith("Cashier A ["));
    expect(rowB?.total).toBe("1000.00");
    expect(Number(rowB?.commission)).toBe(10);
    expect(rowA).toBeFalsy();

    // Repeating the same cashier is not a silent success.
    const same = await send(owner, `/sales/${sale.id}/cashier`, {
      cashierId: cashierB.user.id,
    });
    expect(same.status).toBe(400);
    expect(same.body.error.code).toBe("CASHIER_UNCHANGED");
  }, 60000);

  it("moves the returns of the invoice with it", async () => {
    await resetQuota();
    const sale = await sell(cashierA, cashierA, ["CC-500", "CC-300"], "800");
    const returned = await send(owner, `/sales/${sale.id}/returns`, {
      shiftId: shift.id,
      reason: "مقاس غلط",
      reasonType: "CHANGE_MIND",
      method: "CASH",
      items: [
        {
          saleItemId: sale.items.find((i: any) => i.variantId === v["CC-300"]).id,
          quantity: 1,
          sellable: true,
        },
      ],
    });
    expect(returned.status).toBe(200);

    const changed = await send(owner, `/sales/${sale.id}/cashier`, {
      cashierId: cashierB.user.id,
    });
    expect(changed.status).toBe(200);

    const rows = await cashierRows(owner);
    const rowB = rows.find((r) => String(r.label).startsWith("Cashier B ["));
    // 1000 from the first invoice + (800 sale − 300 return) from this one.
    expect(rowB?.total).toBe("1500.00");
  }, 60000);

  it("refuses the change on exchange invoices instead of resolving the conflict", async () => {
    await resetQuota();
    const original = await sell(cashierA, cashierA, ["CC-1000"], "1000");
    const exchange = await send(
      owner,
      `/sales/${original.id}/exchanges/net`,
      {
        returned: {
          shiftId: shift.id,
          reason: "استبدال مقاس",
          reasonType: "CHANGE_MIND",
          method: "CASH",
          items: [
            {
              saleItemId: original.items[0].id,
              quantity: 1,
              sellable: true,
            },
          ],
        },
        replacement: {
          shiftId: shift.id,
          items: [{ variantId: v["CC-500"], quantity: 1 }],
          payments: [],
        },
      },
    );
    expect(exchange.status).toBe(201);
    const replacement = exchange.body.data.replacement;
    expect(replacement.userId).toBe(cashierA.user.id);

    for (const id of [original.id, replacement.id]) {
      const blocked = await send(owner, `/sales/${id}/cashier`, {
        cashierId: cashierB.user.id,
      });
      expect(blocked.status).toBe(409);
      expect(blocked.body.error.code).toBe("EXCHANGE_CASHIER_LOCKED");
      expect(blocked.body.error.message).toContain("استبدال");
    }
    const after = await db.sale.findMany({
      where: { id: { in: [original.id, replacement.id] } },
      select: { userId: true },
    });
    expect(after.every((s) => s.userId === cashierA.user.id)).toBe(true);
    expect(
      await db.auditLog.count({
        where: {
          action: "CASHIER_CHANGE",
          reference: { in: [original.id, replacement.id] },
        },
      }),
    ).toBe(0);
  }, 60000);

  it("lets a role that was granted the permission change it", async () => {
    await resetQuota();
    const sale = await sell(cashierA, cashierA, ["CC-500"], "500");
    const changed = await send(supervisor, `/sales/${sale.id}/cashier`, {
      cashierId: cashierB.user.id,
    });
    expect(changed.status).toBe(200);
    const entry = await db.auditLog.findFirst({
      where: { action: "CASHIER_CHANGE", reference: sale.id },
    });
    expect(entry!.userId).toBe(supervisor.user.id);
  }, 60000);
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
  await mkdir("test-results/sale-cashier", { recursive: true });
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

async function openInvoice(
  page: import("@playwright/test").Page,
  url: string,
  receiptNumber: string,
) {
  await page.goto(url + "/admin/sales");
  const row = page.getByRole("row").filter({ hasText: receiptNumber }).first();
  await ui(row).toBeVisible();
  await row.getByRole("button", { name: "عرض الفاتورة" }).first().click();
  const dialog = page.getByRole("dialog");
  await ui(dialog).toBeVisible();
  return dialog;
}

describe.sequential("cashier change on screen", () => {
  it("changes the cashier from the invoice and shows the new name", async () => {
    await resetQuota();
    const sale = await sell(cashierA, cashierA, ["CC-300"], "300");
    await withApp(async ({ url, page }) => {
      const dialog = await openInvoice(page, url, sale.receiptNumber);
      await dialog
        .getByRole("button", { name: "تغيير الكاشير", exact: true })
        .click();
      await ui(page.getByTestId("cashier-change-form")).toBeVisible();
      await page.getByLabel("الكاشير الجديد").selectOption({
        label: "Cashier B",
      });
      await page.screenshot({
        path: "test-results/sale-cashier/before.png",
        fullPage: true,
      });
      const response = page.waitForResponse(
        (r) =>
          r.url().endsWith(`/sales/${sale.id}/cashier`) &&
          r.request().method() === "POST",
      );
      await page.getByRole("button", { name: "تأكيد التغيير" }).click();
      expect((await response).status()).toBe(200);
      await ui(page.getByTestId("cashier-change-form")).toHaveCount(0);
      await ui(page.getByTestId("invoice-cashier")).toContainText("Cashier B");
      await ui(page.getByTestId("invoice-cashier")).toContainText(
        "الإيصال المطبوع الأصلي باسم Cashier A",
      );
      await page.screenshot({
        path: "test-results/sale-cashier/after.png",
        fullPage: true,
      });
      const stored = await db.sale.findUniqueOrThrow({
        where: { id: sale.id },
      });
      expect(stored.userId).toBe(cashierB.user.id);
    });
  }, 180000);

  it("shows the new permission under the sales group", async () => {
    await resetQuota();
    await withApp(async ({ url, page }) => {
      await page.goto(url + "/admin/roles");
      await page
        .getByRole("button", { name: "دور جديد", exact: true })
        .click();
      const dialog = page.getByRole("dialog");
      await ui(dialog).toBeVisible();
      const group = dialog.getByRole("heading", { name: "المبيعات", exact: true });
      await group.scrollIntoViewIfNeeded();
      await ui(
        dialog.getByText("تعديل كاشير الفاتورة", { exact: true }),
      ).toBeVisible();
      await dialog.screenshot({
        path: "test-results/sale-cashier/permission.png",
      });
    });
  }, 180000);

  it("moves the cashier report figures in front of the user", async () => {
    await resetQuota();
    const sale = await sell(cashierA, cashierA, ["CC-1000"], "1000");
    await withApp(async ({ url, page }) => {
      const card = (name: string) =>
        page.locator(".cashier-report-card").filter({ hasText: name }).first();
      const net = async (name: string) => {
        const target = card(name);
        if ((await target.count()) === 0) return 0;
        const cell = target.locator("tbody tr td").nth(1);
        return Number((await cell.innerText()).replace(/,/g, ""));
      };
      const showReport = async () => {
        await resetQuota();
        await page.goto(url + "/admin/reports");
        await page
          .getByLabel("نوع التقرير", { exact: true })
          .selectOption("cashier");
        await ui(page.locator(".cashier-report-card").first()).toBeVisible({
          timeout: 20000,
        });
      };
      await showReport();
      const beforeA = await net("Cashier A"),
        beforeB = await net("Cashier B");
      expect(beforeA).toBeGreaterThanOrEqual(1000);
      await page.screenshot({
        path: "test-results/sale-cashier/report-before.png",
        fullPage: true,
      });

      const dialog = await openInvoice(page, url, sale.receiptNumber);
      await dialog
        .getByRole("button", { name: "تغيير الكاشير", exact: true })
        .click();
      await page.getByLabel("الكاشير الجديد").selectOption({
        label: "Cashier B",
      });
      const response = page.waitForResponse(
        (r) =>
          r.url().endsWith(`/sales/${sale.id}/cashier`) &&
          r.request().method() === "POST",
      );
      await page.getByRole("button", { name: "تأكيد التغيير" }).click();
      expect((await response).status()).toBe(200);

      await showReport();
      const afterA = await net("Cashier A"),
        afterB = await net("Cashier B");
      expect(afterA).toBeCloseTo(beforeA - 1000, 2);
      expect(afterB).toBeCloseTo(beforeB + 1000, 2);
      await page.screenshot({
        path: "test-results/sale-cashier/report-after.png",
        fullPage: true,
      });
    });
  }, 180000);
});
