/* eslint-disable @typescript-eslint/no-unused-vars -- test setup is shared with retail.test.ts; not every helper is used here */
import { registerRound2Tests } from "./round2-scenarios";
import { pickSmartOption } from "./smart-select";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import EmbeddedPostgres from "embedded-postgres";
import { mkdtemp, mkdir, readFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import request from "supertest";
import type { Express } from "express";
import type { PrismaClient } from "@prisma/client";
import { chromium, expect as browserExpect, type Page } from "@playwright/test";
import { preview } from "vite";
import { createServer as createSocketServer } from "node:net";
import { registerCompletionTests } from "./completion-scenarios";
const origin = "http://localhost:5173",
  password = randomBytes(24).toString("hex");
let pg: EmbeddedPostgres,
  db: PrismaClient,
  app: Express,
  owner: any,
  cashier: any,
  manager: any,
  branch: any,
  location: any,
  register: any,
  shift: any,
  variant: any,
  product: any,
  supplier: any,
  purchase: any,
  sale: any;
let pgStarted = false;
let pgPort = 55439;
const availablePort = () =>
  new Promise<number>((resolvePort) => {
    const socket = createSocketServer();
    socket.listen(0, "127.0.0.1", () => {
      const address = socket.address() as { port: number };
      socket.close(() => resolvePort(address.port));
    });
  });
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
async function openSidebarPage(page: Page, name: string) {
  const link = page
    .locator(".sidebar")
    .getByRole("link", { name, exact: true, includeHidden: true });
  if ((await link.count()) === 0) {
    await page.getByRole("link", { name, exact: true }).click();
    return;
  }
  if (!(await link.isVisible())) {
    const group = await link.evaluate((el) =>
      el.closest("[data-nav-group]")?.getAttribute("data-nav-group"),
    );
    if (!group) throw new Error(`Sidebar destination unavailable: ${name}`);
    await page.locator(`[data-nav-group="${group}"] > button`).click();
  }
  await link.click();
}
async function pickPosCustomer(page: Page, phone = "01012340001") {
  const input = page.getByRole("combobox", {
    name: "رقم العميل أو الاسم",
    exact: true,
  });
  await input.fill(phone);
  const option = page
    .getByRole("listbox", { name: "نتائج بحث العملاء", exact: true })
    .getByRole("option")
    .first();
  const add = page.getByRole("button", {
    name: "إضافة العميل واختياره",
    exact: true,
  });
  await browserExpect(option.or(add)).toBeVisible();
  if (await option.isVisible()) await option.click();
  else await add.click();
  await browserExpect(page.locator(".customer-picker-selected")).toBeVisible();
}
async function send(
  who: any,
  path: string,
  body: any,
  key = crypto.randomUUID(),
) {
  return who.agent
    .post(`/api${path}`)
    .set("Origin", process.env.APP_ORIGIN ?? origin)
    .set("X-CSRF-Token", who.csrf)
    .set("Idempotency-Key", key)
    .send(body);
}
async function patchSend(who: any, path: string, body: any) {
  return who.agent
    .patch(`/api${path}`)
    .set("Origin", process.env.APP_ORIGIN ?? origin)
    .set("X-CSRF-Token", who.csrf)
    .send(body);
}
async function resetFixtureQuota() {
  const { apiRateLimiter } = await import("../apps/api/src/app.js");
  apiRateLimiter.resetKey("127.0.0.1");
  apiRateLimiter.resetKey("::ffff:127.0.0.1");
}
// One shared drawer per Cairo day: reuse the open shift or reopen today's.
async function drawerShift() {
  const open = await db.cashShift.findFirst({ where: { closedAt: null } });
  if (open) return open;
  const latest = await db.cashShift.findFirstOrThrow({
    orderBy: { openedAt: "desc" },
  });
  const reopened = await send(owner, `/shifts/${latest.id}/reopen`, {});
  expect(reopened.status).toBe(200);
  return reopened.body.data;
}
// The cashier selected on the shared POS device (the user holding the exact
// Arabic cashier role).
async function pickPosCashier(page: Page) {
  // The new POS only renders the cashier picker when the signed-in user
  // cannot sell as themselves (owners and managers sell directly).
  const combo = page.getByRole("combobox", {
    name: "اسم الكاشير",
    exact: true,
  });
  if (await combo.count())
    await pickSmartOption(page, "اسم الكاشير", cashier.user.name);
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
  const logs: string[] = [];
  pg = new EmbeddedPostgres({
    databaseDir: directory,
    user: "az_test",
    password,
    port: pgPort,
    persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    postgresFlags: ["-h", "127.0.0.1"],
    onLog: (message) => {
      logs.push(String(message));
    },
    onError: (message) => {
      logs.push(String(message));
    },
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
  branch = await db.branch.findFirstOrThrow();
  location = await db.stockLocation.findFirstOrThrow();
  register = await db.register.findFirstOrThrow();
}, 180000);
afterAll(async () => {
  await db?.$disconnect();
  if (pgStarted) await pg.stop();
}, 180000);
const R: string[] = [];
const rec = (c: string, expected: string, actual: string, ok: boolean) => {
  R.push(
    `${ok ? "PASS" : "FAIL"} | ${c} | expected: ${expected} | actual: ${actual}`,
  );
  console.log("CASE " + R[R.length - 1]);
};
describe.sequential("exchange replacement attribution", () => {
  it("covers every exchange and return scenario", async () => {
    const settings = await db.systemSetting.findUniqueOrThrow({
      where: { key: "store" },
    });
    await db.systemSetting.update({
      where: { key: "store" },
      data: {
        value: {
          ...(settings.value as any),
          taxRate: "14",
          taxMode: "INCLUSIVE",
        },
      },
    });
    const roles = await db.role.findMany();
    const arabic = roles.find((v: any) => v.name === "كاشير")!;
    const refundRole = await db.role.create({ data: { name: "RefundOnly" } });
    for (const key of ["sales.create", "sales.refund", "sales.view_own"])
      await db.rolePermission.create({
        data: { roleId: refundRole.id, permissionKey: key },
      });
    const mk = async (name: string, email: string, roleIds: string[]) =>
      expect(
        (await send(owner, "/users", { name, email, password, roleIds }))
          .status,
      ).toBe(201);
    const roleId = (n: string) => roles.find((v: any) => v.name === n)!.id;
    await mk("Cashier A", "a@example.test", [roleId("CASHIER"), arabic.id]);
    await mk("Cashier D", "d@example.test", [roleId("CASHIER"), arabic.id]);
    await mk("Manager B", "b@example.test", [roleId("MANAGER"), arabic.id]);
    await mk("Manager C", "c@example.test", [roleId("MANAGER"), arabic.id]);
    await mk("Refunder R", "r@example.test", [refundRole.id]);
    const A = await login("a@example.test"),
      D = await login("d@example.test"),
      B = await login("b@example.test"),
      C = await login("c@example.test"),
      Rf = await login("r@example.test");
    const opened = await send(A, "/shifts/open", {
      registerId: register.id,
      openingCash: "0",
    });
    expect(opened.status).toBe(201);
    const shift = opened.body.data,
      category = await db.category.findFirstOrThrow();
    const prod = await send(owner, "/products", {
      nameAr: "Scenario",
      sku: "SC",
      categoryId: category.id,
      variants: [
        { sku: "JACKET", price: "1000" },
        { sku: "SKIRT", price: "500" },
        { sku: "SHIRT", price: "300" },
        { sku: "SHIRT300B", price: "300" },
        { sku: "SHIRT400", price: "400" },
        { sku: "SHIRT200", price: "200" },
      ],
    });
    expect(prod.status).toBe(201);
    const v: any = Object.fromEntries(
      prod.body.data.variants.map((x: any) => [x.sku, x.id]),
    );
    for (const id of Object.values(v))
      await send(owner, "/inventory/adjustments", {
        variantId: id,
        locationId: location.id,
        quantity: 50,
        reason: "open",
        cost: "100",
      });
    const sell = async (
      who: any,
      cashier: any,
      skus: string[],
      total: string,
    ) => {
      const r = await send(who, "/sales", {
        shiftId: shift.id,
        ...(cashier ? { cashierId: cashier.user.id } : {}),
        items: skus.map((s) => ({ variantId: v[s], quantity: 1 })),
        payments: [{ method: "CASH", amount: total }],
      });
      expect(r.status).toBe(201);
      return r.body.data;
    };
    const item = (sale: any, sku: string) =>
      sale.items.find((i: any) => i.variantId === v[sku]);
    const exch = (
      who: any,
      sale: any,
      retSkus: string[],
      repl: string[],
      pay = "",
    ) =>
      send(who, `/sales/${sale.id}/exchanges/net`, {
        returned: {
          shiftId: shift.id,
          reason: "exchange test",
          method: "CASH",
          items: retSkus.map((s) => ({
            saleItemId: item(sale, s).id,
            quantity: 1,
            sellable: true,
          })),
        },
        replacement: {
          shiftId: shift.id,
          cashierId: who.user.id,
          items: repl.map((s) => ({ variantId: v[s], quantity: 1 })),
          payments: pay ? [{ method: "CASH", amount: pay }] : [],
        },
      });
    const owns = async (id: string) =>
      db.sale.findUniqueOrThrow({ where: { id } });
    const range = () => {
      const from = new Date(Date.now() - 5 * 86400000).toISOString(),
        to = new Date(Date.now() + 86400000).toISOString();
      return { from, to };
    };
    const dash = async (r = range()) => {
      const d = await owner.agent.get(
        `/api/reports/dashboard?from=${r.from}&to=${r.to}`,
      );
      return {
        total: d.body.data.totalSalesWithTax,
        rows: Object.fromEntries(
          d.body.data.cashiers.map((c: any) => [c.name, c]),
        ),
      };
    };
    const snap = (c: any) =>
      c
        ? `${c.invoices}/${c.salesWithTax}/${c.returnsWithTax}/${c.grossSales}`
        : "absent";

    // 1) standalone return on an older invoice stays on its owner
    const old = await sell(A, A, ["JACKET", "SKIRT", "SHIRT"], "1800");
    await new Promise((r) => setTimeout(r, 1500));
    const tMid = new Date();
    await new Promise((r) => setTimeout(r, 1500));
    const ret = await send(C, `/sales/${old.id}/returns`, {
      shiftId: shift.id,
      reason: "return only",
      method: "CASH",
      items: [
        { saleItemId: item(old, "SHIRT").id, quantity: 1, sellable: true },
      ],
    });
    expect(ret.status).toBe(200);
    const today = {
      from: tMid.toISOString(),
      to: new Date(Date.now() + 86400000).toISOString(),
    };
    const d1 = await dash(today),
      d1w = await dash();
    rec(
      "1 standalone return on old invoice",
      "A inv0 sales0 ret300 after-300, C absent; wide range A 1/1800/300/1500",
      `today A=${snap(d1.rows["Cashier A"])} C=${snap(d1.rows["Manager C"])}; wide A=${snap(d1w.rows["Cashier A"])}`,
      snap(d1.rows["Cashier A"]) === "0/0.00/300.00/-300.00" &&
        !d1.rows["Manager C"] &&
        snap(d1w.rows["Cashier A"]) === "1/1800.00/300.00/1500.00",
    );
    expect(snap(d1.rows["Cashier A"])).toBe("0/0.00/300.00/-300.00");
    expect(d1.rows["Manager C"]).toBeUndefined();
    // 8) partial return (1 of 3 items) -> same invoice as above; invoice status
    const oldNow = await db.sale.findUniqueOrThrow({ where: { id: old.id } });
    rec(
      "8 partial return, 1 of 3 items",
      "status PARTIALLY_RETURNED, return total 300",
      `${oldNow.status}/${ret.body.data.total}`,
      oldNow.status === "PARTIALLY_RETURNED" && ret.body.data.total === "300",
    );
    expect(oldNow.status).toBe("PARTIALLY_RETURNED");

    // 2) equal price exchange
    const s2 = await sell(A, A, ["SHIRT"], "300");
    const e2 = await exch(B, s2, ["SHIRT"], ["SHIRT300B"]);
    expect(e2.status).toBe(201);
    const o2 = await owns(e2.body.data.replacement.id);
    rec(
      "2 equal-price exchange",
      "diff 0, replacement.userId=A, operator=B",
      `diff ${e2.body.data.difference}, user ${o2.userId === A.user.id ? "A" : "?"}, op ${o2.operatorId === B.user.id ? "B" : "?"}`,
      Number(e2.body.data.difference) === 0 &&
        o2.userId === A.user.id &&
        o2.operatorId === B.user.id,
    );
    expect(o2.userId).toBe(A.user.id);
    // 3) lower-price exchange
    const s3 = await sell(A, A, ["JACKET", "SKIRT", "SHIRT"], "1800");
    const e3 = await exch(B, s3, ["JACKET"], ["SHIRT400"]);
    expect(e3.status).toBe(201);
    const o3 = await owns(e3.body.data.replacement.id);
    rec(
      "3 lower-price exchange (jacket 1000 -> shirt 400)",
      "diff -600, replacement on A",
      `diff ${e3.body.data.difference}, user ${o3.userId === A.user.id ? "A" : "?"}`,
      Number(e3.body.data.difference) === -600 && o3.userId === A.user.id,
    );
    expect(Number(e3.body.data.difference)).toBe(-600);
    // 4) higher-price exchange
    const s4 = await sell(A, A, ["SHIRT"], "300");
    const e4 = await exch(B, s4, ["SHIRT"], ["JACKET"], "700");
    expect(e4.status).toBe(201);
    const o4 = await owns(e4.body.data.replacement.id);
    rec(
      "4 higher-price exchange (shirt 300 -> jacket 1000, customer pays 700)",
      "diff +700, replacement on A (whole 1000 on A)",
      `diff ${e4.body.data.difference}, user ${o4.userId === A.user.id ? "A" : "?"}, total ${o4.total}`,
      Number(e4.body.data.difference) === 700 && o4.userId === A.user.id,
    );
    expect(o4.userId).toBe(A.user.id);
    // 5) chained exchange
    const e5 = await exch(
      C,
      e3.body.data.replacement,
      ["SHIRT400"],
      ["SKIRT"],
      "100",
    );
    expect(e5.status).toBe(201);
    const e5b = await exch(
      B,
      e5.body.data.replacement,
      ["SKIRT"],
      ["SHIRT200"],
    );
    expect(e5b.status).toBe(201);
    const o5 = await owns(e5.body.data.replacement.id),
      o5b = await owns(e5b.body.data.replacement.id);
    rec(
      "5 chained exchange (2 hops, different operators)",
      "both replacements on A",
      `${o5.userId === A.user.id ? "A" : "?"},${o5b.userId === A.user.id ? "A" : "?"}`,
      o5.userId === A.user.id && o5b.userId === A.user.id,
    );
    expect(o5b.userId).toBe(A.user.id);
    // 9) multi-item replacement in one exchange
    const s9 = await sell(D, D, ["JACKET", "SKIRT"], "1500");
    const e9 = await exch(
      B,
      s9,
      ["SKIRT"],
      ["SHIRT", "SHIRT300B", "SHIRT400"],
      "500",
    );
    expect(e9.status).toBe(201);
    const o9 = await owns(e9.body.data.replacement.id);
    rec(
      "9 multi-item replacement (1 returned, 3 new)",
      "diff +500, replacement on D, 3 lines",
      `diff ${e9.body.data.difference}, user ${o9.userId === D.user.id ? "D" : "?"}, lines ${e9.body.data.replacement.items.length}`,
      Number(e9.body.data.difference) === 500 &&
        o9.userId === D.user.id &&
        e9.body.data.replacement.items.length === 3,
    );
    expect(o9.userId).toBe(D.user.id);
    // 6) original owner is a manager (not selectable for the exchanging manager)
    const s6 = await sell(B, null, ["JACKET", "SKIRT"], "1500");
    const e6 = await exch(C, s6, ["JACKET"], ["SHIRT400"]);
    rec(
      "6 original seller is a manager, exchange by another manager",
      "201, replacement on manager B",
      `${e6.status}, ${e6.status === 201 && (await owns(e6.body.data.replacement.id)).userId === B.user.id ? "B" : "?"}`,
      e6.status === 201 &&
        (await owns(e6.body.data.replacement.id)).userId === B.user.id,
    );
    expect(e6.status).toBe(201);
    // 7) original owner deactivated
    const s7 = await sell(D, D, ["JACKET"], "1000");
    await db.user.update({ where: { id: D.user.id }, data: { active: false } });
    const e7 = await exch(C, s7, ["JACKET"], ["SHIRT400"]);
    rec(
      "7 original seller deactivated",
      "201, replacement on D",
      `${e7.status}, ${e7.status === 201 && (await owns(e7.body.data.replacement.id)).userId === D.user.id ? "D" : "?"}`,
      e7.status === 201 &&
        (await owns(e7.body.data.replacement.id)).userId === D.user.id,
    );
    expect(e7.status).toBe(201);
    // 11) receipt
    rec(
      "11 printed receipt of replacement",
      "cashierName = Cashier A",
      String(e3.body.data.replacement.receiptSnapshot.cashierName),
      e3.body.data.replacement.receiptSnapshot.cashierName === "Cashier A",
    );
    expect(e3.body.data.replacement.receiptSnapshot.cashierName).toBe(
      "Cashier A",
    );
    // 12) operator still sees the invoice they created (role without sales.view_all)
    const s12 = await sell(A, A, ["JACKET"], "1000");
    const e12 = await exch(Rf, s12, ["JACKET"], ["SHIRT400"]);
    expect(e12.status).toBe(201);
    const list = await Rf.agent.get("/api/sales?limit=100");
    const ids = (list.body.data ?? []).map((x: any) => x.id);
    const one = await Rf.agent.get(
      `/api/sales/${e12.body.data.replacement.id}`,
    );
    const other = await Rf.agent.get(`/api/sales/${s2.id}`);
    rec(
      "12 operator without view_all sees replacement they made",
      "in list + detail 200; unrelated invoice 403",
      `list ${ids.includes(e12.body.data.replacement.id)}, detail ${one.status}, unrelated ${other.status}`,
      ids.includes(e12.body.data.replacement.id) &&
        one.status === 200 &&
        other.status === 403,
    );
    expect(one.status).toBe(200);
    expect(other.status).toBe(403);
    // 13) cash movement + shift unchanged
    const mv = await db.cashMovement.findMany({
      where: { reference: e3.body.data.returned.id },
    });
    const rep3 = await db.sale.findUniqueOrThrow({
      where: { id: e3.body.data.replacement.id },
    });
    const mvSale = await db.cashMovement.findMany({
      where: { shiftId: shift.id, userId: B.user.id },
    });
    rec(
      "13 cash movement + shift",
      "REFUND -600 on operator B, same shift; replacement shift = same",
      `${mv.map((m: any) => m.type + " " + m.amount + " " + (m.userId === B.user.id ? "B" : "?")).join(";")}; shift same ${rep3.shiftId === shift.id}`,
      mv.length === 1 &&
        Number(mv[0].amount) === -600 &&
        mv[0].userId === B.user.id &&
        rep3.shiftId === shift.id,
    );
    expect(mv[0].userId).toBe(B.user.id);
    expect(mvSale.length).toBeGreaterThan(0);
    // 10) reports agree
    const dw = await dash();
    const det = await owner.agent.get(
      `/api/reports/detail/cashier?from=${range().from}&to=${range().to}`,
    );
    const cat = await owner.agent.get(
      `/api/reports/detail/category?from=${range().from}&to=${range().to}`,
    );
    const prodRep = await owner.agent.get(
      `/api/reports/detail/product?from=${range().from}&to=${range().to}`,
    );
    const sum = (rows: any[], k: string) =>
      rows.reduce((s, r) => s + Number(r[k]), 0).toFixed(2);
    const tableSum = Object.values(dw.rows)
      .reduce((s: number, c: any) => s + Number(c.grossSales), 0)
      .toFixed(2);
    const detSum = sum(det.body.data, "total"),
      catSum = sum(cat.body.data, "total"),
      prSum = sum(prodRep.body.data, "total");
    const same = Object.values(dw.rows).every((c: any) => {
      const dr = det.body.data.find((r: any) => r.label.startsWith(c.name));
      return dr && Number(dr.total) === Number(c.grossSales);
    });
    rec(
      "10 reports agree",
      "dashboard table = detailed cashier = category = product = summary",
      `summary ${dw.total}; table ${tableSum}; detail ${detSum}; category ${catSum}; product ${prSum}; per-cashier match ${same}`,
      [tableSum, detSum, catSum, prSum].every(
        (x) => x === Number(dw.total).toFixed(2),
      ) && same,
    );
    console.log(
      "DASHROWS " +
        JSON.stringify(
          Object.values(dw.rows).map((c: any) => ({
            n: c.name,
            inv: c.invoices,
            sales: c.salesWithTax,
            ret: c.returnsWithTax,
            after: c.grossSales,
          })),
        ),
    );
    console.log(
      "DETAILROWS " +
        JSON.stringify(
          det.body.data.map((r: any) => ({
            l: r.label,
            tot: r.total,
            com: r.commission,
          })),
        ),
    );
    expect(R.filter((r) => r.startsWith("FAIL"))).toEqual([]);
  });
});
