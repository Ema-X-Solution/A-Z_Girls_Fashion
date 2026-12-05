-- Link a store order to the sale invoice it was converted into.
ALTER TABLE "StoreOrder" ADD COLUMN "saleId" UUID;
CREATE UNIQUE INDEX "StoreOrder_saleId_key" ON "StoreOrder"("saleId");
ALTER TABLE "StoreOrder" ADD CONSTRAINT "StoreOrder_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE SET NULL ON UPDATE CASCADE;
