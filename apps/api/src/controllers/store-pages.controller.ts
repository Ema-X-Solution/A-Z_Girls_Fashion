import type { RequestHandler } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db, assert, audit, json, transaction } from "../lib/db.js";
import { storePageDefaults } from "../lib/store-pages-defaults.js";
import { actor } from "../middleware/auth.js";
import { route, uuid } from "../utils/http.js";

// The store's pages live in the database so the owner can edit every text in Arabic and
// English from the dashboard. A fresh database starts from the copy the store shipped
// with; after that the rows are the only source.

const sectionInput = z.object({
  titleAr: z.string().trim().max(200).default(""),
  titleEn: z.string().trim().max(200).default(""),
  bodyAr: z.string().trim().max(4000).default(""),
  bodyEn: z.string().trim().max(4000).default(""),
});

const pageInput = z.object({
  titleAr: z.string().trim().max(200),
  titleEn: z.string().trim().max(200),
  introAr: z.string().trim().max(1000),
  introEn: z.string().trim().max(1000),
  published: z.boolean(),
});

const withSections = { sections: { orderBy: { position: "asc" } } } as const;

export async function ensureStorePages(client: any = db) {
  const count = await client.storePage.count();
  if (count > 0) return;
  for (const page of storePageDefaults) {
    try {
      await client.storePage.create({
        data: {
          slug: page.slug,
          kind: page.kind,
          position: page.position,
          titleAr: page.titleAr,
          titleEn: page.titleEn,
          introAr: page.introAr,
          introEn: page.introEn,
          sections: {
            create: page.sections.map((section) => ({
              position: section.position,
              titleAr: section.titleAr,
              titleEn: section.titleEn,
              bodyAr: section.bodyAr,
              bodyEn: section.bodyEn,
            })),
          },
        },
      });
    } catch (error) {
      // Another request seeded the same page first; the slug is unique, so this is fine.
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    }
  }
}

async function pageBySlug(slug: string) {
  const page = await db.storePage.findUnique({ where: { slug }, include: withSections });
  assert(page, "NOT_FOUND", "الصفحة غير موجودة.", 404);
  return page;
}

// The contact page stays in the storefront code: it shows live settings and channels,
// so it is not one of the editable text pages.
const editable = { slug: { not: "contact" } } as const;

export const handleGetStorePages: RequestHandler = route(async (_req, res) => {
  await ensureStorePages();
  const rows = await db.storePage.findMany({ where: editable, orderBy: { position: "asc" }, include: withSections });
  res.json({ data: json(rows) });
});

export const handlePatchStorePage: RequestHandler = route(async (req, res) => {
  const input = pageInput.parse(req.body);
  const page = await pageBySlug(String(req.params.slug));
  const row = await transaction(async (tx) => {
    const updated = await tx.storePage.update({ where: { id: page.id }, data: input, include: withSections });
    await audit(tx, actor(req).id, "STORE_PAGE_UPDATE", page.id, { slug: page.slug });
    return updated;
  });
  res.json({ data: json(row) });
});

export const handlePostStorePageSection: RequestHandler = route(async (req, res) => {
  const input = sectionInput.parse(req.body);
  const page = await pageBySlug(String(req.params.slug));
  const row = await transaction(async (tx) => {
    const last = await tx.storePageSection.findFirst({ where: { pageId: page.id }, orderBy: { position: "desc" } });
    const created = await tx.storePageSection.create({
      data: { ...input, pageId: page.id, position: (last?.position ?? -1) + 1 },
    });
    await audit(tx, actor(req).id, "STORE_PAGE_SECTION_CREATE", created.id, { slug: page.slug });
    return created;
  });
  res.status(201).json({ data: json(row) });
});

export const handlePatchStorePageSection: RequestHandler = route(async (req, res) => {
  const input = sectionInput.parse(req.body);
  const sectionId = uuid(req.params.sectionId);
  const page = await pageBySlug(String(req.params.slug));
  const row = await transaction(async (tx) => {
    const section = await tx.storePageSection.findUnique({ where: { id: sectionId } });
    assert(section && section.pageId === page.id, "NOT_FOUND", "القسم غير موجود.", 404);
    const updated = await tx.storePageSection.update({ where: { id: sectionId }, data: input });
    await audit(tx, actor(req).id, "STORE_PAGE_SECTION_UPDATE", sectionId, { slug: page.slug });
    return updated;
  });
  res.json({ data: json(row) });
});

export const handleDeleteStorePageSection: RequestHandler = route(async (req, res) => {
  const sectionId = uuid(req.params.sectionId);
  const page = await pageBySlug(String(req.params.slug));
  await transaction(async (tx) => {
    const section = await tx.storePageSection.findUnique({ where: { id: sectionId } });
    assert(section && section.pageId === page.id, "NOT_FOUND", "القسم غير موجود.", 404);
    await tx.storePageSection.delete({ where: { id: sectionId } });
    await audit(tx, actor(req).id, "STORE_PAGE_SECTION_DELETE", sectionId, { slug: page.slug });
  });
  res.json({ data: { ok: true } });
});

export const handlePutStorePageSectionOrder: RequestHandler = route(async (req, res) => {
  const input = z.object({ ids: z.array(z.string().uuid()).min(1).max(200) }).parse(req.body);
  const page = await pageBySlug(String(req.params.slug));
  const rows = await transaction(async (tx) => {
    const existing = await tx.storePageSection.findMany({ where: { pageId: page.id }, select: { id: true } });
    const known = new Set(existing.map((row) => row.id));
    assert(input.ids.every((id) => known.has(id)) && input.ids.length === known.size, "INVALID_ORDER", "ترتيب الأقسام غير صحيح.", 400);
    for (const [position, id] of input.ids.entries()) {
      await tx.storePageSection.update({ where: { id }, data: { position } });
    }
    await audit(tx, actor(req).id, "STORE_PAGE_SECTION_ORDER", page.id, { slug: page.slug });
    return tx.storePageSection.findMany({ where: { pageId: page.id }, orderBy: { position: "asc" } });
  });
  res.json({ data: json(rows) });
});

// Public: the storefront renders whatever the owner saved, in the chosen language.
export const handleGetStorefrontPage: RequestHandler = route(async (req, res) => {
  await ensureStorePages();
  const page = await db.storePage.findUnique({ where: { slug: String(req.params.slug) }, include: withSections });
  assert(page && page.published, "NOT_FOUND", "الصفحة غير موجودة.", 404);
  res.json({ data: json(page) });
});
