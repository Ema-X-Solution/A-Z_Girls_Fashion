-- Store pages the owner edits from the dashboard: privacy, terms, returns, shipping,
-- FAQ and contact. Each page has ordered sections with Arabic and English text.
CREATE TABLE "StorePage" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'doc',
    "titleAr" TEXT NOT NULL DEFAULT '',
    "titleEn" TEXT NOT NULL DEFAULT '',
    "introAr" TEXT NOT NULL DEFAULT '',
    "introEn" TEXT NOT NULL DEFAULT '',
    "published" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "StorePage_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StorePage_slug_key" ON "StorePage"("slug");

CREATE TABLE "StorePageSection" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "pageId" UUID NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "titleAr" TEXT NOT NULL DEFAULT '',
    "titleEn" TEXT NOT NULL DEFAULT '',
    "bodyAr" TEXT NOT NULL DEFAULT '',
    "bodyEn" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "StorePageSection_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "StorePageSection_pageId_position_idx" ON "StorePageSection"("pageId", "position");

ALTER TABLE "StorePageSection" ADD CONSTRAINT "StorePageSection_pageId_fkey"
    FOREIGN KEY ("pageId") REFERENCES "StorePage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
