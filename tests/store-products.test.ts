import express, { type NextFunction, type Request, type Response } from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import { db, type AppError } from "../apps/api/src/lib/db";
import { storeRouter } from "../apps/api/src/routes/store.routes";
import { slugify } from "../apps/api/src/utils/slug";
import { permissions, roleDefaults } from "../packages/shared/src/index";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";
let products: Record<string, any>;
let updates: any[];
const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  req.actor = {
    id: A, name: "TEST", email: "t@example.test", roles: ["X"], discountLimit: "0",
    permissions: req.get("x-no-store") ? ["products.view"] : ["store.products.manage"],
  };
  next();
});
app.use("/api", storeRouter);
app.use((error: AppError, _req: Request, res: Response, _next: NextFunction) => {
  res.status(error instanceof ZodError ? 400 : error.status ?? 500).json({ code: error.code });
});
beforeEach(() => {
  updates = [];
  products = {
    [A]: { id: A, sku: "SKU-A", nameAr: "فستان صيفي", nameEn: "Summer Dress", status: "ACTIVE", imageUrl: null, storeSlug: null, storeVisible: false, _count: { storeImages: 1 } },
    [B]: { id: B, sku: "SKU-B", nameAr: "بلوزة", nameEn: null, status: "ACTIVE", imageUrl: null, storeSlug: null, storeVisible: false, _count: { storeImages: 0 } },
  };
  vi.spyOn(db, "$transaction").mockImplementation(async (fn: any) => fn({
    product: {
      findMany: async ({ where }: any) => where.id.in.map((i: string) => products[i]).filter(Boolean),
      findUnique: async ({ where }: any) => products[where.id],
      findFirst: async () => null,
      update: async ({ where, data }: any) => { updates.push({ id: where.id, data }); return { ...products[where.id], ...data, storeImages: [], variants: [], category: null }; },
    },
    productImage: { count: async ({ where }: any) => products[where.productId]._count.storeImages },
    auditLog: { create: async () => ({}) },
  }));
});
afterEach(() => vi.restoreAllMocks());

describe("store permissions", () => {
  it("lists the five store permissions and keeps them off the manager default", () => {
    const keys = ["store.products.manage", "store.orders.view", "store.orders.manage", "store.settings.manage", "store.reports.view"];
    for (const k of keys) expect(permissions).toContain(k);
    for (const [role, list] of Object.entries(roleDefaults) as [string, readonly string[]][])
      if (role !== "OWNER") for (const k of keys) expect(list).not.toContain(k);
  });
  it("rejects users without store.products.manage", async () => {
    const res = await request(app).post("/api/store/products/bulk-visibility").set("x-no-store", "1").send({ ids: [A], visible: true });
    expect(res.status).toBe(403);
    expect(updates).toHaveLength(0);
  });
});

describe("slugs", () => {
  it("keeps Arabic and Latin letters and drops diacritics and punctuation", () => {
    expect(slugify("Summer Dress (XL)!")).toBe("summer-dress-xl");
    expect(slugify("فُستان  صيفي")).toBe("فستان-صيفي");
    expect(slugify("!!!")).toBe("");
  });
});

describe("bulk visibility", () => {
  it("shows products with images, generates their slug and skips ones without images", async () => {
    const res = await request(app).post("/api/store/products/bulk-visibility").send({ ids: [A, B, C], visible: true });
    expect(res.status).toBe(200);
    expect(res.body.data.updated).toBe(1);
    expect(res.body.data.skipped).toEqual([{ id: B, reason: "NO_IMAGE" }, { id: C, reason: "NOT_FOUND" }]);
    expect(updates).toEqual([{ id: A, data: { storeVisible: true, storeSlug: "summer-dress" } }]);
  });
  it("hides products without requiring images", async () => {
    const res = await request(app).post("/api/store/products/bulk-visibility").send({ ids: [A, B], visible: false });
    expect(res.body.data.updated).toBe(2);
    expect(updates.every((u) => u.data.storeVisible === false)).toBe(true);
  });
});

describe("product patch", () => {
  it("generates a slug when empty and turns blank numbers into null", async () => {
    const res = await request(app).patch(`/api/store/products/${A}`).send({ storeSlug: "", storePrice: "", weightGrams: "" });
    expect(res.status).toBe(200);
    expect(updates[0].data.storeSlug).toBe("summer-dress");
    expect(updates[0].data.storePrice).toBeNull();
    expect(updates[0].data.weightGrams).toBeNull();
  });
  it("refuses to show a product with no images", async () => {
    products[B]._count.storeImages = 0;
    const res = await request(app).patch(`/api/store/products/${B}`).send({ storeVisible: true });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("STORE_NEEDS_IMAGE");
  });
});
