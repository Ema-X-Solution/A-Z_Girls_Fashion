import express, { type NextFunction, type Request, type Response } from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import { db, type AppError } from "../apps/api/src/lib/db";
import { storeRouter } from "../apps/api/src/routes/store.routes";

let row: any;
let upserts: any[];
const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  req.actor = { id: "11111111-1111-4111-8111-111111111111", name: "T", email: "t@example.test", roles: ["X"], discountLimit: "0",
    permissions: req.get("x-none") ? ["store.orders.view"] : ["store.settings.manage"] };
  next();
});
app.use("/api", storeRouter);
app.use((error: AppError, _req: Request, res: Response, _next: NextFunction) => {
  res.status(error instanceof ZodError ? 400 : error.status ?? 500).json({ code: error.code });
});
beforeEach(() => {
  upserts = [];
  row = { id: "default", storeName: "A&Z", supportPhone: "", supportEmail: "", onlinePaymentEnabled: true, cashOnDeliveryEnabled: false,
    paymobApiKey: "SECRET-KEY", paymobIntegrationId: "", paymobIframeId: "", paymobHmacSecret: "SECRET-HMAC", paymobWebhookUrl: "",
    storeLocationIds: [] };
  vi.spyOn(db.storeSettings, "findUnique").mockImplementation((async () => row) as any);
  vi.spyOn(db.stockLocation, "findMany").mockImplementation((async () => [
    { id: "22222222-2222-4222-8222-222222222222", name: "المحل", branch: { name: "الفرع الرئيسي" } },
  ]) as any);
  vi.spyOn(db, "$transaction").mockImplementation(async (fn: any) => fn({
    storeSettings: { upsert: async ({ update }: any) => { upserts.push(update); row = { ...row, ...update }; return row; } },
    auditLog: { create: async () => ({}) },
  }));
});
afterEach(() => vi.restoreAllMocks());

describe("store settings", () => {
  it("requires store.settings.manage", async () => {
    expect((await request(app).get("/api/store/settings").set("x-none", "1")).status).toBe(403);
    expect((await request(app).get("/api/store/shipping-zones").set("x-none", "1")).status).toBe(403);
  });
  it("never returns secret values, only whether they are set", async () => {
    const res = await request(app).get("/api/store/settings");
    expect(JSON.stringify(res.body)).not.toMatch(/SECRET/);
    expect(res.body.data.paymobApiKeySet).toBe(true);
    expect(res.body.data.paymobIframeIdSet).toBe(false);
  });
  it("defaults the store warehouses to the first location until one is chosen", async () => {
    const res = await request(app).get("/api/store/settings");
    expect(res.body.data.storeLocationIds).toEqual([
      "22222222-2222-4222-8222-222222222222",
    ]);
    expect(res.body.data.locations[0].name).toBe("المحل");
  });
  it("stores the chosen warehouses as an ordered list", async () => {
    const ids = [
      "33333333-3333-4333-8333-333333333333",
      "22222222-2222-4222-8222-222222222222",
    ];
    await request(app).put("/api/store/settings").send({ storeLocationIds: ids });
    expect(upserts[0]).toEqual({ storeLocationIds: ids });
  });
  it("keeps a stored secret when the field is left empty and clears it on request", async () => {
    await request(app).put("/api/store/settings").send({ storeName: "New", paymobApiKey: "" });
    expect(upserts[0]).toEqual({ storeName: "New" });
    const res = await request(app).put("/api/store/settings").send({ clearSecrets: ["paymobApiKey"] });
    expect(upserts[1]).toEqual({ paymobApiKey: "" });
    expect(res.body.data.paymobApiKeySet).toBe(false);
    expect(res.body.data.paymobHmacSecretSet).toBe(true);
  });
  it("rejects unknown governorates", async () => {
    expect((await request(app).post("/api/store/shipping-zones").send({ governorate: "Atlantis", fee: "50" })).status).toBe(400);
  });
});
