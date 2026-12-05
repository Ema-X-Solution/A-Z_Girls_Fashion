import type { RequestHandler } from "express";
import { z } from "zod";
import { money } from "@az/shared";
import { db, assert, audit, json, transaction } from "../lib/db.js";
import { actor } from "../middleware/auth.js";
import { route, uuid } from "../utils/http.js";

export const governorates = [
  "القاهرة", "الجيزة", "الإسكندرية", "القليوبية", "الشرقية", "الدقهلية", "البحيرة", "المنوفية", "الغربية",
  "كفر الشيخ", "دمياط", "بورسعيد", "الإسماعيلية", "السويس", "شمال سيناء", "جنوب سيناء", "الفيوم", "بني سويف",
  "المنيا", "أسيوط", "سوهاج", "قنا", "الأقصر", "أسوان", "البحر الأحمر", "الوادي الجديد", "مطروح",
] as const;

const zoneSchema = z.object({
  governorate: z.enum(governorates),
  fee: money,
  freeOver: z.preprocess((v) => (v === "" ? null : v), money.nullable().optional()),
});

export const handleGetShippingZones: RequestHandler = route(async (_req, res) => {
  const rows = await db.shippingZone.findMany({ orderBy: { governorate: "asc" } });
  res.json({ data: json(rows), governorates });
});

export const handlePostShippingZone: RequestHandler = route(async (req, res) => {
  const input = zoneSchema.parse(req.body);
  const row = await transaction(async (tx) => {
    const dup = await tx.shippingZone.findUnique({ where: { governorate: input.governorate } });
    assert(!dup, "ZONE_EXISTS", "هذه المحافظة مضافة بالفعل.", 409);
    const created = await tx.shippingZone.create({ data: { governorate: input.governorate, fee: input.fee, freeOver: input.freeOver ?? null } });
    await audit(tx, actor(req).id, "SHIPPING_ZONE_CREATE", created.id, json(input));
    return created;
  });
  res.status(201).json({ data: json(row) });
});

export const handlePatchShippingZone: RequestHandler = route(async (req, res) => {
  const input = zoneSchema.pick({ fee: true, freeOver: true }).parse(req.body);
  const zoneId = uuid(req.params.id);
  const row = await transaction(async (tx) => {
    const zone = await tx.shippingZone.findUnique({ where: { id: zoneId } });
    assert(zone, "NOT_FOUND", "المنطقة غير موجودة.", 404);
    const updated = await tx.shippingZone.update({ where: { id: zoneId }, data: { fee: input.fee, freeOver: input.freeOver ?? null } });
    await audit(tx, actor(req).id, "SHIPPING_ZONE_UPDATE", zoneId, json(input));
    return updated;
  });
  res.json({ data: json(row) });
});

export const handleDeleteShippingZone: RequestHandler = route(async (req, res) => {
  const zoneId = uuid(req.params.id);
  await transaction(async (tx) => {
    const zone = await tx.shippingZone.findUnique({ where: { id: zoneId } });
    assert(zone, "NOT_FOUND", "المنطقة غير موجودة.", 404);
    await tx.shippingZone.delete({ where: { id: zoneId } });
    await audit(tx, actor(req).id, "SHIPPING_ZONE_DELETE", zoneId, { governorate: zone.governorate });
  });
  res.json({ data: { ok: true } });
});

const secretKeys = ["paymobApiKey", "paymobIntegrationId", "paymobIframeId", "paymobHmacSecret"] as const;
const textKeys = ["storeName", "supportPhone", "supportEmail", "paymobWebhookUrl"] as const;

// Contact and social links: the owner picks the kind (or types a custom label) and the URL.
export const socialKinds = ["facebook", "instagram", "whatsapp", "tiktok", "youtube", "x", "snapchat", "linkedin", "threads", "pinterest", "custom"] as const;
const socialLinkSchema = z.object({
  kind: z.enum(socialKinds),
  label: z.string().trim().max(60).default(""),
  url: z.string().trim().min(1).max(300),
});

// The warehouses the store sells from; falls back to the first location until one is picked.
export async function storeWarehouseIds(client: any): Promise<string[]> {
  const settings = await client.storeSettings.findUnique({ where: { id: "default" } });
  const chosen: string[] = settings?.storeLocationIds ?? [];
  if (chosen.length) return chosen;
  const first = await client.stockLocation.findFirst({ orderBy: { createdAt: "asc" } });
  return first ? [first.id as string] : [];
}

// Secrets are never sent back to the browser, only whether each one is set.
function publicSettings(s: any) {
  const out: Record<string, unknown> = {
    id: s.id,
    onlinePaymentEnabled: s.onlinePaymentEnabled,
    cashOnDeliveryEnabled: s.cashOnDeliveryEnabled,
    storeLocationIds: s.storeLocationIds ?? [],
    socialLinks: Array.isArray(s.socialLinks) ? s.socialLinks : [],
  };
  for (const k of textKeys) out[k] = s[k];
  for (const k of secretKeys) out[`${k}Set`] = !!s[k];
  return out;
}

export const handleGetStoreWarehouses: RequestHandler = route(async (_req, res) => {
  const ids = await storeWarehouseIds(db);
  const rows = ids.length
    ? await db.stockLocation.findMany({ where: { id: { in: ids } }, include: { branch: true } })
    : [];
  const ordered = ids
    .map((id) => rows.find((r) => r.id === id))
    .filter(Boolean)
    .map((l: any) => ({ id: l.id, name: l.name, branchName: l.branch?.name ?? "" }));
  res.json({ data: ordered });
});

export const handleGetStoreSettings: RequestHandler = route(async (_req, res) => {
  const row = (await db.storeSettings.findUnique({ where: { id: "default" } })) ?? (await db.storeSettings.create({ data: { id: "default" } }));
  const locations = await db.stockLocation.findMany({
    orderBy: { name: "asc" },
    include: { branch: true },
  });
  res.json({
    data: {
      ...publicSettings(row),
      storeLocationIds: row.storeLocationIds.length ? row.storeLocationIds : locations.slice(0, 1).map((l) => l.id),
      locations: locations.map((l) => ({ id: l.id, name: l.name, branchName: l.branch?.name ?? "" })),
    },
  });
});

const settingsSchema = z.object({
  storeName: z.string().trim().min(1).max(100).optional(),
  supportPhone: z.string().trim().max(30).optional(),
  supportEmail: z.string().trim().max(120).email().or(z.literal("")).optional(),
  onlinePaymentEnabled: z.boolean().optional(),
  cashOnDeliveryEnabled: z.boolean().optional(),
  paymobWebhookUrl: z.string().trim().max(300).url().or(z.literal("")).optional(),
  storeLocationIds: z.array(z.string().uuid()).max(50).optional(),
  socialLinks: z.array(socialLinkSchema).max(12).optional(),
  // Empty string means "leave as is". Use clear* flags to wipe a secret.
  paymobApiKey: z.string().trim().max(2000).optional(),
  paymobIntegrationId: z.string().trim().max(50).optional(),
  paymobIframeId: z.string().trim().max(50).optional(),
  paymobHmacSecret: z.string().trim().max(500).optional(),
  clearSecrets: z.array(z.enum(secretKeys)).max(4).optional(),
});

export const handlePutStoreSettings: RequestHandler = route(async (req, res) => {
  const { clearSecrets = [], ...input } = settingsSchema.parse(req.body);
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if ((secretKeys as readonly string[]).includes(k) && v === "") continue;
    if (v !== undefined) data[k] = v;
  }
  for (const k of clearSecrets) data[k] = "";
  const row = await transaction(async (tx) => {
    const saved = await tx.storeSettings.upsert({ where: { id: "default" }, create: { id: "default", ...data }, update: data });
    await audit(tx, actor(req).id, "STORE_SETTINGS_UPDATE", "default", { fields: Object.keys(data) });
    return saved;
  });
  res.json({ data: publicSettings(row) });
});
