-- Online store SEO for categories: English name for the storefront, a unique Latin
-- slug for the URL, and the title/description pairs used in the page metadata.
ALTER TABLE "Category" ADD COLUMN "nameEn" TEXT;
ALTER TABLE "Category" ADD COLUMN "storeSlug" TEXT;
ALTER TABLE "Category" ADD COLUMN "storeTitleAr" TEXT;
ALTER TABLE "Category" ADD COLUMN "storeTitleEn" TEXT;
ALTER TABLE "Category" ADD COLUMN "storeDescAr" TEXT;
ALTER TABLE "Category" ADD COLUMN "storeDescEn" TEXT;
CREATE UNIQUE INDEX "Category_storeSlug_key" ON "Category"("storeSlug");
