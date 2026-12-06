-- How a supplier return was settled: against the supplier balance (default,
-- the goods simply reduce what we owe) or paid back in cash at the drawer.
ALTER TABLE "PurchaseReturn" ADD COLUMN "refundMethod" TEXT NOT NULL DEFAULT 'CREDIT';
ALTER TABLE "PurchaseReturn" ADD COLUMN "refundAmount" DECIMAL(18,2) NOT NULL DEFAULT 0;
ALTER TABLE "PurchaseReturn" ADD COLUMN "shiftId" UUID;
ALTER TABLE "PurchaseReturn" ADD CONSTRAINT "PurchaseReturn_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "CashShift"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "PurchaseReturn_createdAt_idx" ON "PurchaseReturn"("createdAt");
