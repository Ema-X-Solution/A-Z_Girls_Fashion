-- The warehouses the online store sells from (ordered list of stock location ids).
ALTER TABLE "StoreSettings" ADD COLUMN "storeLocationIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
