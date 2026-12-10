import { beforeAll, afterAll, it, expect } from "vitest";
import { chromium, expect as ui, type Browser } from "@playwright/test";
import { preview, type PreviewServer } from "vite";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";

let browser: Browser, web: PreviewServer, url: string;

beforeAll(async () => {
  web = await preview({
    root: resolve("apps/web"),
    preview: { host: "127.0.0.1", port: 0 },
  });
  url = `http://127.0.0.1:${(web.httpServer.address() as { port: number }).port}`;
  browser = await chromium.launch({
    executablePath: process.env.BROWSER_EXECUTABLE ?? "/usr/bin/google-chrome",
    headless: true,
  });
  await mkdir("test-results/store-link", { recursive: true });
});

afterAll(async () => {
  await browser?.close();
  await new Promise<void>((done) => web?.httpServer.close(() => done()));
});

const product = (id: string, name: string, extra: Record<string, unknown>) => ({
  id,
  nameAr: name,
  sku: `SKU-${id}`,
  status: "ACTIVE",
  category: { id: "c1", name: "فساتين" },
  variants: [
    {
      id: `v${id}`,
      sku: `V-${id}`,
      barcode: `200${id}`,
      price: "500.00",
      options: {},
      balances: [{ quantity: 3 }],
    },
  ],
  ...extra,
});

it("copies the store link of a published product and hides it otherwise", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: url,
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me")
      return route.fulfill({
        json: { data: {
          id: "owner",
          name: "مدير تجريبي",
          roles: ["OWNER"],
          permissions: ["products.view", "products.update"],
          csrf: "test",
        } },
      });
    if (path === "/api/branding" || path === "/api/public/store")
      return route.fulfill({ json: { data: { name: "A&Z Girls Fashion" } } });
    if (path === "/api/products")
      return route.fulfill({
        json: {
          data: [
            product("1", "فستان منشور", {
              storeVisible: true,
              storeSlug: "dress-red",
            }),
            product("2", "فستان مخفي", {
              storeVisible: false,
              storeSlug: "dress-hidden",
            }),
          ],
          total: 2,
        },
      });
    return route.fulfill({ json: { data: [] } });
  });
  await page.goto(`${url}/admin/products`);
  const published = page
    .getByRole("row")
    .filter({ hasText: "فستان منشور" })
    .first();
  const hidden = page.getByRole("row").filter({ hasText: "فستان مخفي" }).first();
  await ui(published).toBeVisible();
  // A product the store does not show has no link to copy.
  await ui(hidden.getByRole("button", { name: "نسخ الرابط" })).toHaveCount(0);

  await published.getByRole("button", { name: "نسخ الرابط" }).click();
  await ui(page.getByRole("status")).toContainText("تم نسخ رابط المنتج");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe(`${url}/p/dress-red`);
  await page.screenshot({
    path: "test-results/store-link/products-copy-link.png",
    fullPage: true,
  });
});
