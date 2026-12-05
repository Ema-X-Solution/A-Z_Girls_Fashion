import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, expect as ui, type Browser } from "@playwright/test";
import { preview, type PreviewServer } from "vite";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";

let browser: Browser;
let web: PreviewServer;
let url: string;

beforeAll(async () => {
  web = await preview({
    root: resolve("apps/web"),
    preview: { host: "127.0.0.1", port: 0 },
  });
  url = `http://127.0.0.1:${(web.httpServer.address() as { port: number }).port}`;
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || undefined,
    headless: true,
  });
  await mkdir("test-results/stocktake", { recursive: true });
});
afterAll(async () => {
  await browser?.close();
  await new Promise<void>((done) => web?.httpServer.close(() => done()));
});

const item = (
  n: number,
  name: string,
  options: Record<string, string>,
  supplierCode: string | null,
  sup: { name: string; code: string } | null,
  expected: number,
) => ({
  countId: "c1",
  variantId: `variant-${n}`,
  expected,
  actual: null,
  variant: {
    sku: `VAR-MWUJU0VH-${9000 + n}`,
    options,
    product: { nameAr: name, supplierCode, primarySupplier: sup },
  },
});

const COUNT = {
  id: "3f9c2a1e-0000-4000-8000-000000000000",
  status: "OPEN",
  mode: "CUTOFF",
  cutoff: "2026-12-02T09:41:00.000Z",
  items: [
    item(
      1,
      "بنطلون جينز واسع",
      { المقاس: "38", اللون: "أزرق" },
      "J-9",
      { name: "الأمل للملابس الجاهزة", code: "SUP-0002" },
      6,
    ),
    item(
      2,
      "فستان سهرة ساتان",
      { المقاس: "S", اللون: "أسود" },
      "27001",
      { name: "مصنع النور", code: "SUP-0001" },
      7,
    ),
    item(
      3,
      "فستان سهرة ساتان",
      { المقاس: "M", اللون: "أسود" },
      "27001",
      { name: "مصنع النور", code: "SUP-0001" },
      5,
    ),
    item(4, "حزام جلد", { اللون: "أسود" }, null, null, 4),
  ],
};

const BASE_PERMISSIONS = [
  "dashboard.view",
  "sales.today",
  "quick_access.view",
  "inventory.view",
  "inventory.count",
  "inventory.adjust",
];

async function open(
  width: number,
  roles: string[],
  todayHits: string[],
  permissions: string[] = BASE_PERMISSIONS,
) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date("2026-12-02T20:30:00Z")); // 22:30 Cairo
  await context.route("**/api/**", async (route) => {
    const request = new URL(route.request().url());
    let data: unknown = [];
    let extra = {};
    if (request.pathname === "/api/auth/me")
      data = {
        id: "11111111-1111-4111-8111-111111111111",
        name: "TEST",
        email: "t@example.test",
        roles,
        permissions,
        csrf: "x",
        discountLimit: "0",
      };
    else if (
      ["/api/store", "/api/public/store", "/api/branding"].includes(
        request.pathname,
      )
    )
      data = { name: "A&Z Girls Fashion", taxRate: "0", taxMode: "EXCLUSIVE" };
    else if (request.pathname === "/api/inventory/stock-counts") {
      data = [COUNT];
      extra = { total: 1, page: 1, pageSize: 25, hasNext: false };
    } else if (request.pathname === "/api/reports/today-sales") {
      todayHits.push(request.pathname);
      data = { totalSalesWithTax: "3032.00", orders: 3, returns: "0" };
    }
    await route.fulfill({ json: { data, ...extra } });
  });
  return { context, page };
}

describe("stock count modal and quick-access today card", () => {
  it("shows name, supplier numbers and supplier name instead of VAR codes", async () => {
    const { context, page } = await open(1440, ["OWNER"], []);
    try {
      await page.goto(`${url}/admin/inventory`);
      await page.getByRole("button", { name: "جلسات الجرد" }).click();
      await page.getByRole("button", { name: "فتح الجرد" }).click();
      const modal = page.getByRole("dialog");
      await ui(modal).toContainText("فستان سهرة ساتان");
      await ui(modal).toContainText("27001 • SUP-0001");
      await ui(modal).toContainText("مصنع النور");
      await ui(modal).not.toContainText("VAR-");
      await ui(modal.locator(".stock-count-item")).toHaveCount(4);
      // Sorted by supplier (Arabic order), no-supplier items last.
      const first = await modal
        .locator(".stock-count-item")
        .first()
        .innerText();
      expect(first).toContain("الأمل للملابس الجاهزة");
      const last = await modal.locator(".stock-count-item").last().innerText();
      expect(last).toContain("حزام جلد");
      const href = await modal
        .getByRole("link", { name: /طباعة ورقة الجرد/ })
        .getAttribute("href");
      expect(href).toBe(`/api/inventory/stock-counts/${COUNT.id}/pdf`);
      await page.screenshot({
        path: "test-results/stocktake/modal-desktop.png",
      });
    } finally {
      await context.close();
    }
  });

  it("shows today-only sales on quick access for owner, manager and cashier, not other roles", async () => {
    const hits: string[] = [];
    const owner = await open(1440, ["OWNER"], hits);
    try {
      await owner.page.goto(`${url}/admin/quick-access`);
      await ui(owner.page.getByTestId("today-sales")).toContainText("3,032.00");
      await ui(owner.page.getByTestId("today-sales")).toContainText("اليوم");
      expect(hits.at(-1)).toBe("/api/reports/today-sales");
      await owner.page.screenshot({
        path: "test-results/stocktake/quick-access-desktop.png",
      });
    } finally {
      await owner.context.close();
    }
    const manager = await open(1440, ["MANAGER"], hits);
    try {
      await manager.page.goto(`${url}/admin/quick-access`);
      await ui(manager.page.getByTestId("today-sales")).toBeVisible();
    } finally {
      await manager.context.close();
    }
    const cashier = await open(1440, ["كاشير"], hits);
    try {
      await cashier.page.goto(`${url}/admin/quick-access`);
      await ui(
        cashier.page.getByRole("heading", { name: "الوصول السريع" }),
      ).toBeVisible();
      await ui(cashier.page.getByTestId("today-sales")).toBeVisible();
      await ui(cashier.page.getByTestId("today-sales")).toContainText(
        "اليوم فقط",
      );
      await cashier.page.screenshot({
        path: "test-results/stocktake/quick-access-cashier.png",
      });
      const other = await open(
        1440,
        ["WAREHOUSE"],
        hits,
        BASE_PERMISSIONS.filter((p) => p !== "sales.today"),
      );
      try {
        await other.page.goto(`${url}/admin/quick-access`);
        await ui(other.page.getByTestId("today-sales")).toHaveCount(0);
      } finally {
        await other.context.close();
      }
      // Arabic cashier role with dashboard.view but without sales.today.
      const without = await open(
        1440,
        ["كاشير"],
        hits,
        BASE_PERMISSIONS.filter((p) => p !== "sales.today"),
      );
      try {
        const before = hits.length;
        await without.page.goto(`${url}/admin/quick-access`);
        await ui(
          without.page.getByRole("heading", { name: "الوصول السريع" }),
        ).toBeVisible();
        await ui(without.page.getByTestId("today-sales")).toHaveCount(0);
        expect(hits.length).toBe(before);
        await without.page.screenshot({
          path: "test-results/stocktake/quick-access-cashier-without.png",
        });
      } finally {
        await without.context.close();
      }
    } finally {
      await cashier.context.close();
    }
  });
});
