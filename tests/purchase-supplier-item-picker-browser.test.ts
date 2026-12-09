import { beforeAll, afterAll, describe, it, expect } from "vitest";
import EmbeddedPostgres from "embedded-postgres";
import { chromium, expect as ui, type Browser } from "@playwright/test";
import { createServer, type ViteDevServer } from "vite";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import type { Server } from "node:http";
import type { PrismaClient } from "@prisma/client";

// Purchase invoice item picker: only the chosen supplier's products, each row
// showing name + size/colour + supplier code (Amr, 2026-12-09).
let pg: EmbeddedPostgres,
  db: PrismaClient,
  browser: Browser,
  web: ViteDevServer,
  api: Server;
const password = randomBytes(24).toString("hex");
let supplierA: string, supplierB: string, locationId: string;
let aVariant: string, aSecondVariant: string, bVariant: string, bNoCode: string;

beforeAll(async () => {
  await mkdir(".test-data", { recursive: true });
  const { createServer: createSocketServer } = await import("node:net");
  const port = await new Promise<number>((done) => {
    const server = createSocketServer();
    server.listen(0, "127.0.0.1", () => {
      const port = (server.address() as { port: number }).port;
      server.close(() => done(port));
    });
  });
  pg = new EmbeddedPostgres({
    databaseDir: await mkdtemp(resolve(".test-data/supplier-items-")),
    user: "az_test",
    password,
    port,
    persistent: false,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    postgresFlags: ["-h", "127.0.0.1"],
    onLog: () => {},
    onError: () => {},
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase("az_supplier_items");
  process.env.DATABASE_URL = `postgresql://az_test:${password}@127.0.0.1:${port}/az_supplier_items`;
  process.env.APP_ORIGIN = "http://127.0.0.1:5173";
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
  const { PrismaClient: Client } = await import("@prisma/client");
  db = new Client();
  const { hash } = await import("argon2");
  const { permissions } = await import("@az/shared");
  await db.permission.createMany({
    data: permissions.map((key) => ({ key })),
    skipDuplicates: true,
  });
  const role = await db.role.create({
    data: {
      name: "OWNER",
      permissions: {
        create: permissions.map((permissionKey) => ({ permissionKey })),
      },
    },
  });
  const user = await db.user.create({
    data: {
      name: "اختبار محلي",
      email: "local@example.test",
      passwordHash: await hash(password),
      roles: { create: { roleId: role.id } },
    },
  });
  const branch = await db.branch.create({ data: { name: "فرع اختبار محلي" } });
  locationId = (
    await db.stockLocation.create({
      data: { name: "مخزن اختبار محلي", branchId: branch.id },
    })
  ).id;
  supplierA = (await db.supplier.create({ data: { name: "مورد أول" } })).id;
  supplierB = (await db.supplier.create({ data: { name: "مورد ثانٍ" } })).id;
  const category = await db.category.create({ data: { name: "ملابس اختبار" } });
  const variant = (
    nameAr: string,
    index: number,
    supplierCode: string | null,
    primarySupplierId: string | null,
    options: Record<string, string>,
  ) =>
    db.product
      .create({
        data: {
          nameAr,
          sku: `PRODUCT-${index}`,
          categoryId: category.id,
          createdBy: user.id,
          supplierCode,
          primarySupplierId,
          variants: {
            create: {
              sku: `STYLE-${index}`,
              barcode: `622100${String(index).padStart(6, "0")}`,
              price: 200,
              cost: 100,
              options,
            },
          },
        },
        include: { variants: true },
      })
      .then((product) => product.variants[0].id);
  aVariant = await variant("بنطالون", 1, "27001", supplierA, {
    المقاس: "32",
    اللون: "أسود",
  });
  aSecondVariant = await variant("بنطالون", 2, "27002", supplierA, {
    المقاس: "34",
    اللون: "أزرق",
  });
  bVariant = await variant("بنطالون", 3, "99001", supplierB, {
    المقاس: "32",
    اللون: "أسود",
  });
  bNoCode = await variant("بلوزة", 4, null, supplierB, { المقاس: "M" });
  // A product nobody is primary supplier for must not leak into any supplier.
  await variant("بنطالون", 5, "55555", null, { المقاس: "36" });
  const app = (await import("../apps/api/src/app")).default;
  api = app.listen(3001, "127.0.0.1");
  web = await createServer({
    root: resolve("apps/web"),
    server: { host: "127.0.0.1", port: 5173, strictPort: true },
  });
  await web.listen();
  browser = await chromium.launch({
    ...(process.env.BROWSER_CHANNEL
      ? { channel: process.env.BROWSER_CHANNEL }
      : { executablePath: "/usr/bin/google-chrome" }),
    headless: true,
  });
  await mkdir("test-results/supplier-items", { recursive: true });
}, 120000);

afterAll(async () => {
  await browser?.close();
  await web?.close();
  if (api) await new Promise<void>((done) => api.close(() => done()));
  await db?.$disconnect();
  await pg?.stop();
}, 120000);

describe("purchase invoice items follow the chosen supplier", () => {
  it("lists only that supplier's products with name, size and supplier code", async () => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1100 },
    });
    try {
      const login = await context.request.post(
        "http://127.0.0.1:3001/api/auth/login",
        {
          headers: { Origin: "http://127.0.0.1:5173" },
          data: { email: "local@example.test", password },
        },
      );
      expect(login.status()).toBe(200);
      const options = async (supplierId: string) => {
        const response = await context.request.get(
          `http://127.0.0.1:3001/api/purchases/item-options?q=&offset=0&supplierId=${supplierId}`,
          { headers: { Origin: "http://127.0.0.1:5173" } },
        );
        expect(response.status()).toBe(200);
        return (await response.json()) as { data: { id: string }[] };
      };
      expect((await options(supplierA)).data.map((v) => v.id)).toEqual([
        aSecondVariant,
        aVariant,
      ]);
      expect((await options(supplierB)).data.map((v) => v.id)).toEqual([
        bNoCode,
        bVariant,
      ]);
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto("http://127.0.0.1:5173/admin/purchases");
      await page
        .getByRole("button", { name: "أمر شراء جديد", exact: true })
        .click();
      const dialog = page.getByRole("dialog");
      await dialog.locator('[name="locationId"]').selectOption(locationId);
      const search = dialog.getByRole("combobox", { name: "الصنف" });
      const picker = dialog.locator('[name="v0"]');
      // No supplier yet: the item field stays closed until one is chosen.
      await ui(search).toBeDisabled();
      await ui(dialog.getByText("اختر المورد أولًا")).toBeVisible();
      await dialog.locator('[name="supplierId"]').selectOption(supplierA);
      await ui(search).toBeEnabled();
      await search.click();
      await ui(
        dialog.locator('.smart-select:has([name="v0"])').getByRole("status"),
      ).toContainText("2 نتيجة");
      const labels = await picker.locator("option").allTextContents();
      expect(labels.slice(1)).toEqual([
        "بنطالون • 34 / أزرق • كود المورد 27002",
        "بنطالون • 32 / أسود • كود المورد 27001",
      ]);
      await page.screenshot({
        path: "test-results/supplier-items/supplier-a-1440.png",
        fullPage: true,
      });
      await picker.selectOption(aVariant);
      await ui(search).toHaveValue("بنطالون • 32 / أسود • كود المورد 27001");
      await ui(dialog.locator('[name="c0"]')).toHaveValue("100");
      // Switching supplier rescopes the list and keeps the auto SUP code as
      // the fallback for a product without a manual supplier code.
      await dialog.locator('[name="supplierId"]').selectOption(supplierB);
      await search.click();
      await ui(
        dialog.locator('.smart-select:has([name="v0"])').getByRole("status"),
      ).toContainText("2 نتيجة");
      // The item already chosen on the line stays visible even though it
      // belongs to the previous supplier, so its label is never lost.
      expect(
        (await picker.locator("option").allTextContents()).slice(1),
      ).toEqual([
        "بنطالون • 32 / أسود • كود المورد 27001",
        "بلوزة • M • كود المورد SUP-0002",
        "بنطالون • 32 / أسود • كود المورد 99001",
      ]);
      await page.screenshot({
        path: "test-results/supplier-items/supplier-b-1440.png",
        fullPage: true,
      });
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 60000);
});
