import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, expect as ui, type Browser } from "@playwright/test";
import { preview, type PreviewServer } from "vite";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";

let browser: Browser, web: PreviewServer, url: string;
const rows = [
  {
    variantId: "v-12",
    productId: "p-1",
    productName: "فستان بناتي صيفي قطن مطبوع بالورود",
    sku: "FLOW-DRESS-12",
    options: { المقاس: "12", اللون: "أزرق" },
    supplierId: "s-1",
    supplierName: "مورد أول للملابس",
    received: 10,
    sold: 3,
    onHand: 10,
    variance: -3,
  },
  {
    variantId: "v-10",
    productId: "p-1",
    productName: "فستان بناتي صيفي قطن مطبوع بالورود",
    sku: "FLOW-DRESS-10",
    options: { المقاس: "10", اللون: "أحمر" },
    supplierId: "s-1",
    supplierName: "مورد أول للملابس",
    received: 5,
    sold: 0,
    onHand: 5,
    variance: 0,
  },
  {
    variantId: "v-12",
    productId: "p-1",
    productName: "فستان بناتي صيفي قطن مطبوع بالورود",
    sku: "FLOW-DRESS-12",
    options: { المقاس: "12", اللون: "أزرق" },
    supplierId: "s-2",
    supplierName: "مورد ثاني للأقمشة",
    received: 4,
    sold: 3,
    onHand: 10,
    variance: -9,
  },
];

beforeAll(async () => {
  web = await preview({
    root: resolve("apps/web"),
    preview: { host: "127.0.0.1", port: 0 },
  });
  url = `http://127.0.0.1:${(web.httpServer.address() as { port: number }).port}`;
  browser = await chromium.launch({
    executablePath: "/usr/bin/google-chrome",
    headless: true,
  });
  await mkdir("test-results/supplier-flow", { recursive: true });
});
afterAll(async () => {
  await browser?.close();
  await new Promise<void>((done) => web?.httpServer.close(() => done()));
});

describe("supplier item flow tab in the built Arabic UI", () => {
  it.each([1440, 390])(
    "groups the sheet per supplier and shows the variance at %spx",
    async (width) => {
      const context = await browser.newContext({
        viewport: { width, height: 1000 },
      });
      try {
        const page = await context.newPage();
        const queries: URLSearchParams[] = [];
        await page.clock.setFixedTime(new Date("2026-12-06T00:30:00Z"));
        await context.route("**/api/**", async (route) => {
          const request = new URL(route.request().url());
          let data: unknown = [];
          if (request.pathname === "/api/auth/me")
            data = {
              id: "11111111-1111-4111-8111-111111111111",
              name: "TEST Owner",
              email: "owner@example.test",
              roles: ["OWNER"],
              permissions: [
                "inventory.view",
                "inventory.adjust",
                "inventory.count",
                "purchases.view",
              ],
              csrf: "fixture-csrf",
              discountLimit: "0",
            };
          else if (
            ["/api/store", "/api/public/store", "/api/branding"].includes(
              request.pathname,
            )
          )
            data = { name: "A&Z Girls Fashion", taxRate: "14" };
          else if (request.pathname === "/api/options/locations")
            data = [{ id: "loc-1", name: "مخزن الحدائق" }];
          else if (request.pathname === "/api/inventory/supplier-flow") {
            queries.push(request.searchParams);
            await route.fulfill({
              json: { data: rows, total: rows.length, page: 1, pageSize: 25 },
            });
            return;
          }
          await route.fulfill({ json: { data } });
        });
        await page.goto(`${url}/admin/inventory`);
        await page.getByRole("button", { name: "حركة الأصناف بالمورد" }).click();
        await ui(
          page.getByRole("button", { name: /مورد أول للملابس/ }),
        ).toBeVisible();
        await ui(page.getByText("FLOW-DRESS-12").first()).toBeVisible();
        expect(queries.at(-1)?.get("from")).toBe("2026-11-30T22:00:00.000Z");
        expect(queries.at(-1)?.get("to")).toBe("2026-12-06T21:59:59.999Z");
        // Both suppliers carry the same size/color with their own "جبت".
        await ui(page.getByRole("button", { name: /مورد ثاني للأقمشة/ })).toBeVisible();
        await ui(page.locator(".flow-gap").first()).toHaveText("-3");
        if (width === 1440)
          await page.screenshot({
            path: "test-results/supplier-flow/desktop.png",
            fullPage: true,
          });
        // Collapsing a supplier keeps the other sections open.
        await page.getByRole("button", { name: /مورد أول للملابس/ }).click();
        await ui(page.getByText("FLOW-DRESS-10")).toHaveCount(0);
        if (width === 1440)
          await page.screenshot({
            path: "test-results/supplier-flow/desktop-collapsed.png",
            fullPage: true,
          });
      } finally {
        await context.close();
      }
    },
  );
});
