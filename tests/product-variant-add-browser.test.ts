import { beforeAll, afterAll, it, expect } from "vitest";
import { chromium, expect as ui, type Browser } from "@playwright/test";
import { preview, type PreviewServer } from "vite";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";

// The "+ لون/مقاس" row in the product screen: optional price (saved as 0),
// duplicate guard and the request it sends for a new size/color of an existing
// product.
let browser: Browser, web: PreviewServer, url: string;

beforeAll(async () => {
  web = await preview({
    root: resolve("apps/web"),
    preview: { host: "127.0.0.1", port: 0 },
  });
  url = `http://127.0.0.1:${(web.httpServer.address() as { port: number }).port}`;
  browser = await chromium.launch({
    executablePath:
      process.env.BROWSER_EXECUTABLE ?? "/usr/bin/google-chrome",
    headless: true,
  });
  await mkdir("test-results/product-variant-add", { recursive: true });
});
afterAll(async () => {
  await browser?.close();
  await new Promise<void>((done) => web?.httpServer.close(() => done()));
});

it("adds one size/color from the product screen at 0 price and refuses a duplicate", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  const variants = [
    { id: "v1", sku: "VAR-1", barcode: "200000000001", price: "300.00", minStock: 2, options: { المقاس: "M", اللون: "أحمر" }, balances: [{ quantity: 4, location: { name: "المخزن الرئيسي" } }] },
    { id: "v2", sku: "VAR-2", barcode: "200000000002", price: "320.00", minStock: 2, options: { المقاس: "L", اللون: "أحمر" }, balances: [{ quantity: 1, location: { name: "المخزن الرئيسي" } }] },
  ];
  const product = () => ({
    id: "p1",
    nameAr: "فستان بناتي",
    sku: "PRD-1",
    imageUrl: null,
    description: "",
    returnRule: "STANDARD",
    primarySupplierId: null,
    supplierCode: null,
    status: "ACTIVE",
    category: { id: "c1", name: "فساتين" },
    variants,
  });
  const posts: { path: string; body: any }[] = [];
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me")
      return route.fulfill({
        json: {
          data: {
            id: "owner",
            name: "مدير تجريبي",
            roles: ["OWNER"],
            permissions: [
              "products.view",
              "products.create",
              "products.update",
              "products.change_price",
              "products.archive",
            ],
            csrf: "test",
          },
        },
      });
    if (path === "/api/branding" || path === "/api/public/store")
      return route.fulfill({ json: { data: { name: "A&Z Girls Fashion" } } });
    if (path === "/api/products" && request.method() === "GET") {
      const params = new URL(request.url()).searchParams;
      if (params.get("countOnly")) return route.fulfill({ json: { data: [], total: 0 } });
      return route.fulfill({ json: { data: [product()], total: 1, page: 1, pageSize: 25 } });
    }
    if (path === "/api/products/p1" && request.method() === "GET")
      return route.fulfill({ json: { data: product() } });
    if (path === "/api/products/p1/variants" && request.method() === "POST") {
      const body = request.postDataJSON();
      posts.push({ path, body });
      variants.push({
        id: "v3",
        sku: "VAR-3",
        barcode: "200000000003",
        price: body.price,
        minStock: body.minStock ?? 2,
        options: body.options,
        balances: [],
      });
      return route.fulfill({ status: 201, json: { data: variants[variants.length - 1] } });
    }
    return route.fulfill({ json: { data: [] } });
  });

  try {
    await page.goto(`${url}/admin/products`);
    await ui(page.getByText("فستان بناتي")).toBeVisible();
    await page.getByRole("button", { name: "التفاصيل", exact: true }).click();
    const modal = page.locator(".modal");
    await ui(modal).toBeVisible();
    await ui(modal.getByText("المتغيرات والأسعار")).toBeVisible();
    const addButton = modal.getByRole("button", { name: "لون/مقاس", exact: true });
    await ui(addButton).toBeVisible();
    await modal.screenshot({ path: "test-results/product-variant-add/1-product-modal.png" });

    // Open the row and fill the four fields; the price stays empty on purpose.
    await addButton.click();
    const row = modal.locator(".variant-add");
    await ui(row).toBeVisible();
    const size = row.getByLabel("المقاس", { exact: true });
    const color = row.getByLabel("اللون", { exact: true });
    const minStock = row.getByLabel("الحد الأدنى", { exact: true });
    const price = row.getByLabel("السعر", { exact: true });
    await size.fill("XL");
    await color.fill("أزرق");
    await minStock.fill("3");
    // The price is optional: a new size/color is added at 0 and priced later
    // from the purchase invoice.
    await ui(price).toHaveValue("");
    await row.screenshot({ path: "test-results/product-variant-add/2-variant-add-row.png" });
    await row.getByRole("button", { name: "إضافة", exact: true }).click();
    await ui(page.locator(".variant-add")).toHaveCount(0);
    await ui(modal.getByRole("cell", { name: "XL / أزرق", exact: true })).toBeVisible();
    await ui(modal.getByRole("cell", { name: "0.00 EGP", exact: true })).toBeVisible();
    expect(posts).toEqual([
      {
        path: "/api/products/p1/variants",
        body: { options: { المقاس: "XL", اللون: "أزرق" }, price: "0.00", minStock: 3 },
      },
    ]);
    await modal.screenshot({ path: "test-results/product-variant-add/3-variant-added.png" });

    // A size/color the product already has is still refused before any request.
    await addButton.click();
    const again = modal.locator(".variant-add");
    await again.getByLabel("المقاس", { exact: true }).fill("m");
    await again.getByLabel("اللون", { exact: true }).fill("احمر");
    await again.getByLabel("السعر", { exact: true }).fill("350");
    await again.getByRole("button", { name: "إضافة", exact: true }).click();
    await ui(again.getByRole("alert")).toHaveText(
      "المقاس واللون دول موجودين بالفعل لهذا المنتج.",
    );
    expect(posts).toHaveLength(1);
    await again.screenshot({ path: "test-results/product-variant-add/4-duplicate-refused.png" });
  } finally {
    await page.close();
  }
});
