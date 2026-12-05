import { beforeAll, afterAll, describe, it, expect } from "vitest";
import EmbeddedPostgres from "embedded-postgres";
import { mkdtemp, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import request from "supertest";
import { chromium, expect as ui } from "@playwright/test";
import { preview } from "vite";
import { createServer as createSocketServer } from "node:net";
import ExcelJS from "exceljs";

const origin = "http://localhost:5173",
  password = randomBytes(24).toString("hex");
let pg: any,
  db: any,
  app: any,
  owner: any,
  location: any,
  register: any,
  pgPort = 0,
  pgStarted = false;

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
    .set("Idempotency-Key", crypto.randomUUID())
    .send(body);
}

const day = (value: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value);

beforeAll(async () => {
  pgPort = await new Promise<number>((resolvePort) => {
    const socket = createSocketServer();
    socket.listen(0, "127.0.0.1", () => {
      const address = socket.address() as { port: number };
      socket.close(() => resolvePort(address.port));
    });
  });
  await mkdir(".test-data", { recursive: true });
  const directory = await mkdtemp(resolve(".test-data/closing-"));
  const logs: string[] = [];
  pg = new EmbeddedPostgres({
    databaseDir: directory,
    user: "az_test",
    password,
    port: pgPort,
    persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    postgresFlags: ["-h", "127.0.0.1"],
    onLog: (message) => logs.push(String(message)),
    onError: (message) => logs.push(String(message)),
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
  try {
    await pg.start();
    pgStarted = true;
  } catch {
    throw new Error(
      `Isolated PostgreSQL startup failed: ${logs.slice(-10).join("\n")}`,
    );
  }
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
  // Keep a plain 10% invoice discount inside the owner's own limit.
  await db.user.update({
    where: { id: owner.user.id },
    data: { discountLimit: 100 },
  });
  owner = await login("owner@example.test");
  location = await db.stockLocation.findFirstOrThrow();
  register = await db.register.findFirstOrThrow();
}, 180000);

afterAll(async () => {
  await db?.$disconnect();
  if (pgStarted) await pg.stop();
}, 180000);

describe.sequential("daily closing report on real PostgreSQL", () => {
  let shift: any, variant: any, cashSale: any;
  it("seeds a drawer day: cash sale with discount, card sale, cash return, cash expense", async () => {
    const category = await db.category.create({ data: { name: "تقفيلة" } });
    const product = await send(owner, "/products", {
      nameAr: "منتج تقفيلة اليوم",
      sku: "CLOSE-TEST",
      categoryId: category.id,
      variants: [
        { sku: "CLOSE-S", barcode: "55112233", price: "100", cost: "20" },
      ],
    });
    expect(product.status).toBe(201);
    variant = product.body.data.variants[0];
    expect(
      (
        await send(owner, "/inventory/adjustments", {
          locationId: location.id,
          variantId: variant.id,
          quantity: 20,
          cost: "20",
          reason: "تقفيلة",
        })
      ).status,
    ).toBe(200);
    const opened = await send(owner, "/shifts/open", {
      registerId: register.id,
      openingCash: "500",
    });
    expect(opened.status).toBe(201);
    shift = opened.body.data;
    const sale = await send(owner, "/sales", {
      shiftId: shift.id,
      items: [{ variantId: variant.id, quantity: 1 }],
      discount: "10",
      payments: [{ method: "CASH", amount: "90" }],
    });
    expect(sale.status).toBe(201);
    cashSale = sale.body.data;
    const card = await send(owner, "/sales", {
      shiftId: shift.id,
      items: [{ variantId: variant.id, quantity: 2 }],
      payments: [{ method: "CARD", amount: "200" }],
    });
    expect(card.status).toBe(201);
    const refund = await send(owner, `/sales/${cashSale.id}/returns`, {
      shiftId: shift.id,
      reason: "اختبار تقفيلة",
      method: "CASH",
      items: [{ saleItemId: cashSale.items[0].id, quantity: 1, sellable: true }],
    });
    expect(refund.status).toBe(200);
    const expense = await send(owner, "/expenses", {
      shiftId: shift.id,
      category: "أخرى",
      amount: "30",
      method: "CASH",
      description: "مصروف تقفيلة",
    });
    expect(expense.status).toBe(201);
    // A card expense counts against the day's net but never leaves the drawer.
    const cardExpense = await send(owner, "/expenses", {
      shiftId: shift.id,
      category: "أخرى",
      amount: "40",
      method: "CARD",
      description: "مصروف بطاقة",
    });
    expect(cardExpense.status).toBe(201);
    const closed = await send(owner, `/shifts/${shift.id}/close`, {
      countedCash: "460",
    });
    expect(closed.status).toBe(200);
    expect(closed.body.data.expectedCash).toBe("470");
    expect(closed.body.data.difference).toBe("-10");
  });

  it("adds a previous day straight in the database so the report groups by day", async () => {
    const previous = new Date(Date.now() - 86400000);
    const previousShift = await db.cashShift.create({
      data: {
        registerId: register.id,
        userId: owner.user.id,
        openingCash: 300,
        openedAt: previous,
        closedAt: new Date(previous.getTime() + 8 * 3600000),
        expectedCash: 350,
        countedCash: 345,
        difference: -5,
      },
    });
    await db.cashMovement.create({
      data: {
        shiftId: previousShift.id,
        userId: owner.user.id,
        type: "SALE",
        amount: 50,
        reference: "previous-day",
        reason: "Cash sale",
      },
    });
    await db.sale.create({
      data: {
        userId: owner.user.id,
        branchId: register.branchId,
        shiftId: previousShift.id,
        subtotal: 50,
        discount: 0,
        tax: 0,
        netBeforeTax: 50,
        total: 50,
        change: 0,
        createdAt: previous,
      },
    });
    await db.expense.create({
      data: {
        category: "أخرى",
        amount: 20,
        method: "CASH",
        description: "مصروف اليوم السابق",
        createdBy: owner.user.id,
        status: "APPROVED",
        date: previous,
        shiftId: previousShift.id,
      },
    });
  });

  const range = () =>
    new URLSearchParams({
      from: new Date(Date.now() - 3 * 86400000).toISOString(),
      to: new Date(Date.now() + 3600000).toISOString(),
    });

  it("reports one row per day with the day's figures, day net, drawer total, count and difference", async () => {
    const r = await owner.agent.get(
      `/api/reports/detail/daily-closing?${range()}`,
    );
    expect(r.status).toBe(200);
    expect(r.body.title).toBe("تقفيلة اليوم");
    const rows = r.body.data;
    expect(rows).toHaveLength(2);
    const today = day(new Date()),
      previous = day(new Date(Date.now() - 86400000));
    // Newest day first.
    expect(rows.map((row: any) => row.label)).toEqual([today, previous]);
    expect(rows[0]).toMatchObject({
      netSales: "200.00",
      returns: "90.00",
      discounts: "10.00",
      expenses: "70.00",
      dayNet: "130.00",
      opening: "500.00",
      expected: "470.00",
      counted: "460.00",
      difference: "-10.00",
    });
    expect(rows[1]).toMatchObject({
      netSales: "50.00",
      returns: "0.00",
      discounts: "0.00",
      expenses: "20.00",
      dayNet: "30.00",
      opening: "300.00",
      expected: "350.00",
      counted: "345.00",
      difference: "-5.00",
    });
    expect(r.body.totals).toMatchObject({
      netSales: "250.00",
      returns: "90.00",
      discounts: "10.00",
      expenses: "90.00",
      dayNet: "160.00",
      opening: "800.00",
      expected: "820.00",
      counted: "805.00",
      difference: "-15.00",
    });
    // The drawer total matches the shift's own close, not a column subtraction:
    // the card sale never entered the drawer.
    const closed = await db.cashShift.findUniqueOrThrow({
      where: { id: shift.id },
    });
    expect(String(closed.expectedCash)).toBe("470");
  });

  it("keeps the card sale out of the drawer and leaves an unclosed day blank", async () => {
    const r = await owner.agent.get(
      `/api/reports/detail/daily-closing?${range()}`,
    );
    expect(r.body.data[0].expected).toBe("470.00");
    const opened = await send(owner, "/shifts/open", {
      registerId: register.id,
      openingCash: "0",
    });
    expect([201, 400, 409]).toContain(opened.status);
    const reopened = await send(owner, `/shifts/${shift.id}/reopen`, {});
    expect(reopened.status).toBe(200);
    const open = await owner.agent.get(
      `/api/reports/detail/daily-closing?${range()}`,
    );
    const todayRow = open.body.data.find(
      (row: any) => row.label === day(new Date()),
    );
    expect(todayRow.counted).toBe("—");
    expect(todayRow.difference).toBe("—");
    expect(todayRow.expected).toBe("470.00");
    expect((await send(owner, `/shifts/${shift.id}/close`, { countedCash: "460" })).status).toBe(200);
  });

  it("exports the same rows and the period total to Excel and PDF", async () => {
    const xlsx = await owner.agent
      .get(`/api/reports/detail/daily-closing?${range()}&format=xlsx`)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => done(null, Buffer.concat(chunks)));
      });
    expect(xlsx.status).toBe(200);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(xlsx.body);
    const sheet = workbook.worksheets[0]!;
    const labels = sheet.getColumn(1).values as string[];
    expect(labels[1]).toBe("اليوم");
    expect(labels).toContain("إجمالي الفترة");
    const totalRow = sheet.getRow(sheet.rowCount);
    expect(totalRow.getCell(1).value).toBe("إجمالي الفترة");
    // صافي اليوم sits before the drawer group, so the drawer total moved right.
    expect(String(totalRow.getCell(6).value)).toBe("160");
    expect(String(totalRow.getCell(8).value)).toBe("820");
    const pdf = await owner.agent.get(
      `/api/reports/detail/daily-closing?${range()}&format=pdf`,
    );
    expect(pdf.status).toBe(200);
    expect(pdf.headers["content-type"]).toContain("application/pdf");
  });

  it("shows the tab in the reports page with the same numbers on desktop and mobile", async () => {
    const http = app.listen(0, "127.0.0.1");
    await new Promise((r) => http.once("listening", r));
    const web = await preview({
      root: resolve("apps/web"),
      preview: {
        host: "127.0.0.1",
        port: 0,
        proxy: { "/api": `http://127.0.0.1:${http.address().port}` },
      },
    });
    const url = `http://127.0.0.1:${(web.httpServer.address() as any).port}`;
    process.env.APP_ORIGIN = url;
    const browser = await chromium.launch({ channel: "chrome", headless: true });
    await mkdir("test-results/daily-closing", { recursive: true });
    try {
      for (const [name, width, height] of [
        ["desktop", 1440, 900],
        ["mobile", 390, 844],
      ] as const) {
        const ctx = await browser.newContext({ viewport: { width, height } });
        const page = await ctx.newPage();
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.goto(url + "/admin/login");
        await page.getByLabel("البريد الإلكتروني").fill("owner@example.test");
        await page.getByLabel("كلمة المرور", { exact: true }).fill(password);
        await page
          .getByRole("button", { name: "تسجيل الدخول", exact: true })
          .click();
        await page.waitForURL((u) => !u.pathname.includes("login"));
        await page.goto(url + "/admin/reports");
        await page.getByRole("tab", { name: "تقفيلة اليوم", exact: true }).click();
        await ui(page.getByText("إجمالي الفترة", { exact: true })).toBeVisible();
        await ui(page.getByText("470.00").first()).toBeVisible();
        await ui(page.getByText("460.00").first()).toBeVisible();
        await page.waitForTimeout(600);
        await page.screenshot({
          path: `test-results/daily-closing/01-${name}.png`,
          fullPage: true,
        });
        // The existing report picker keeps working beside the new tab.
        await page
          .getByRole("tab", { name: "التقارير التفصيلية", exact: true })
          .click();
        await ui(page.getByLabel("نوع التقرير", { exact: true })).toBeVisible();
        await page.screenshot({
          path: `test-results/daily-closing/02-${name}-detail.png`,
          fullPage: true,
        });
        expect(errors).toEqual([]);
        await ctx.close();
      }
    } finally {
      await browser.close();
      await new Promise<void>((done) => web.httpServer.close(() => done()));
      await new Promise<void>((done) => http.close(() => done()));
    }
  }, 120000);
});
