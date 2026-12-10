-- Every sale return gets a printable, scannable number; existing returns are
-- numbered in the order they were created.
ALTER TABLE "SaleReturn" ADD COLUMN "number" BIGSERIAL NOT NULL;
CREATE UNIQUE INDEX "SaleReturn_number_key" ON "SaleReturn"("number");
