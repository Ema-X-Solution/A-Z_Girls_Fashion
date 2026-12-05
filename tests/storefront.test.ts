import express, { type NextFunction, type Request, type Response } from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import { db, type AppError } from "../apps/api/src/lib/db";
import { publicStorefront } from "../apps/api/src/routes/storefront.routes";

const P = "22222222-2222-4222-8222-222222222222";
const V = "33333333-3333-4333-8333-333333333333";
const L = "44444444-4444-4444-8444-444444444444";

const app = express();
app.use(express.json());
app.use("/api", publicStorefront);
app.use((error: AppError, _req: Request, res: Response, _next: NextFunction) => {
  res.status(error instanceof ZodError ? 400 : error.status ?? 500).json({ code: error.code });
});

const product = {
  id: P,
  storeSlug: "dress",
  nameAr: "فستان",
  nameEn: null,
  storeTitleAr: "فستان بناتي",
  storeTitleEn: null,
  storePrice: null,
  compareAtPrice: null,
  imageUrl: null,
  createdAt: new Date(),
  category: { id: "c1", name: "فساتين" },
  storeImages: [{ url: "https://cdn/x.jpg", color: "" }],
  variants: [{ id: V, price: "350.00", options: { size: "6 سنوات", color: "وردي" } }],
  description: "وصف",
  storeDescAr: "",
  storeDescEn: null,
  sku: "SKU1",
  weightGrams: null,
};

let settings: any;
let created: any[];
beforeEach(() => {
  created = [];
  settings = { id: "default", storeName: "A&Z", supportPhone: "", supportEmail: "", onlinePaymentEnabled: false, cashOnDeliveryEnabled: true };
  (db as any).storeSettings = { findUnique: async () => settings };
  (db as any).stockLocation = { findFirst: async () => ({ id: L }) };
  (db as any).stockBalance = { groupBy: async () => [{ variantId: V, _sum: { quantity: 4 } }] };
  (db as any).product = { count: async () => 1, findMany: async () => [product], findFirst: async () => product };
  (db as any).category = { findMany: async () => [{ id: "c1", name: "فساتين", parentId: null, _count: { products: 1 } }] };
  vi.spyOn(db, "$transaction").mockImplementation(async (fn: any) => fn({
    storeSettings: { findUnique: async () => settings },
    shippingZone: { findFirst: async () => ({ governorate: "الإسكندرية", fee: "50.00", freeOver: "1000.00" }) },
    productVariant: { findMany: async () => [{ id: V, price: "350.00", options: { size: "6 سنوات", color: "وردي" }, sku: "SKU1", product: { nameAr: "فستان", storeTitleAr: "فستان بناتي", storePrice: null } }] },
    stockBalance: { groupBy: async () => [{ variantId: V, _sum: { quantity: 4 } }] },
    stockLocation: { findFirst: async () => ({ id: L }) },
    storeOrder: {
      create: async ({ data }: any) => {
        created.push(data);
        return { id: "o1", number: 7n, status: "NEW", subtotal: data.subtotal, shipping: data.shipping, total: data.total, paymentMethod: data.paymentMethod };
      },
    },
  }));
});
afterEach(() => vi.restoreAllMocks());

const order = (extra: Record<string, unknown> = {}) => ({
  customerName: "سارة محمود",
  customerPhone: "01012345678",
  governorate: "الإسكندرية",
  address: "شارع النصر، الدور الثالث",
  paymentMethod: "COD",
  items: [{ variantId: V, quantity: 2 }],
  ...extra,
});

describe("public storefront catalog", () => {
  it("lists only store-visible products with stock from the chosen warehouses", async () => {
    const res = await request(app).get("/api/storefront/products");
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.data[0]).toMatchObject({ slug: "dress", title: "فستان بناتي", price: 350, inStock: true, sizes: ["6 سنوات"] });
  });

  it("hides a product when its warehouses have no stock", async () => {
    (db as any).stockBalance = { groupBy: async () => [] };
    const res = await request(app).get("/api/storefront/products");
    expect(res.body.data[0].inStock).toBe(false);
    expect(res.body.data[0].sizes).toEqual([]);
  });

  it("returns 404 for an unknown slug", async () => {
    (db as any).product = { findFirst: async () => null };
    const res = await request(app).get("/api/storefront/products/nope");
    expect(res.status).toBe(404);
    expect(res.body.code).toBe("PRODUCT_NOT_FOUND");
  });
});

describe("public storefront orders", () => {
  it("refuses a payment method the owner switched off", async () => {
    const res = await request(app).post("/api/storefront/orders").send(order({ paymentMethod: "PAYMOB" }));
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("PAYMENT_METHOD_UNAVAILABLE");
  });

  it("creates the order with server-side prices and free shipping over the threshold", async () => {
    const res = await request(app).post("/api/storefront/orders").send(order({ items: [{ variantId: V, quantity: 3 }] }));
    expect(res.status).toBe(201);
    expect(created[0]).toMatchObject({ subtotal: 1050, shipping: 0, total: 1050, paymentMethod: "COD" });
    expect(created[0].items.create[0]).toMatchObject({ size: "6 سنوات", color: "وردي", unitPrice: 350, total: 1050 });
  });

  it("charges the zone fee below the free-shipping threshold", async () => {
    const res = await request(app).post("/api/storefront/orders").send(order());
    expect(res.status).toBe(201);
    expect(created[0]).toMatchObject({ subtotal: 700, shipping: 50, total: 750 });
  });

  it("blocks ordering more than the warehouses hold", async () => {
    vi.spyOn(db, "$transaction").mockImplementation(async (fn: any) => fn({
      storeSettings: { findUnique: async () => settings },
      shippingZone: { findFirst: async () => ({ governorate: "الإسكندرية", fee: "50.00", freeOver: null }) },
      productVariant: { findMany: async () => [{ id: V, price: "350.00", options: {}, sku: "SKU1", product: { nameAr: "فستان", storeTitleAr: null, storePrice: null } }] },
      stockBalance: { groupBy: async () => [{ variantId: V, _sum: { quantity: 1 } }] },
      stockLocation: { findFirst: async () => ({ id: L }) },
      storeOrder: { create: async ({ data }: any) => { created.push(data); return data; } },
    }));
    const res = await request(app).post("/api/storefront/orders").send(order());
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("OUT_OF_STOCK");
    expect(created).toHaveLength(0);
  });

  it("rejects an unknown governorate instead of shipping for free", async () => {
    vi.spyOn(db, "$transaction").mockImplementation(async (fn: any) => fn({
      storeSettings: { findUnique: async () => settings },
      shippingZone: { findFirst: async () => null },
    }));
    const res = await request(app).post("/api/storefront/orders").send(order({ governorate: "أسوان" }));
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("SHIPPING_UNAVAILABLE");
  });
});
