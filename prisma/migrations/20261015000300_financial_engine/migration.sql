-- Additive Phase 3 migration. Existing rows, enum labels, and opening balances are preserved.
ALTER TABLE "wallets" ADD COLUMN "icon" VARCHAR(24) NOT NULL DEFAULT 'wallet', ADD COLUMN "version" INTEGER NOT NULL DEFAULT 0 CHECK ("version" >= 0);
ALTER TABLE "categories" ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "icon" VARCHAR(24) NOT NULL DEFAULT 'tag', ADD COLUMN "color" VARCHAR(16) NOT NULL DEFAULT 'green',
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 0 CHECK ("version" >= 0);
ALTER TABLE "categories" ADD COLUMN "defaultKey" VARCHAR(48);
CREATE UNIQUE INDEX "categories_userId_defaultKey_key" ON "categories"("userId","defaultKey");
CREATE TYPE "FinancialType" AS ENUM ('INCOME','EXPENSE','TRANSFER','ADJUSTMENT');
CREATE TABLE "financial_transactions" (
  "id" UUID PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "walletId" UUID NOT NULL,
  "destinationWalletId" UUID,
  "categoryId" UUID,
  "type" "FinancialType" NOT NULL,
  "amountCentavos" BIGINT NOT NULL,
  "merchant" VARCHAR(120) NOT NULL DEFAULT '',
  "note" VARCHAR(500) NOT NULL DEFAULT '',
  "occurredAt" DATE NOT NULL,
  "previousBalanceCentavos" BIGINT,
  "targetBalanceCentavos" BIGINT,
  "version" INTEGER NOT NULL DEFAULT 0 CHECK ("version" >= 0),
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  FOREIGN KEY ("walletId", "userId") REFERENCES "wallets"("id","userId") ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY ("destinationWalletId", "userId") REFERENCES "wallets"("id","userId") ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY ("categoryId", "userId") REFERENCES "categories"("id","userId") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CHECK ("amountCentavos" BETWEEN -999999999999999 AND 999999999999999 AND "amountCentavos" <> 0),
  CHECK (
    ("type" IN ('INCOME','EXPENSE') AND "amountCentavos" > 0 AND "categoryId" IS NOT NULL AND "destinationWalletId" IS NULL AND "previousBalanceCentavos" IS NULL AND "targetBalanceCentavos" IS NULL)
    OR ("type" = 'TRANSFER' AND "amountCentavos" > 0 AND "destinationWalletId" IS NOT NULL AND "destinationWalletId" <> "walletId" AND "categoryId" IS NULL AND "previousBalanceCentavos" IS NULL AND "targetBalanceCentavos" IS NULL)
    OR ("type" = 'ADJUSTMENT' AND "destinationWalletId" IS NULL AND "categoryId" IS NULL AND "previousBalanceCentavos" IS NOT NULL AND "targetBalanceCentavos" IS NOT NULL AND "targetBalanceCentavos" >= 0 AND "targetBalanceCentavos" - "previousBalanceCentavos" = "amountCentavos" AND "deletedAt" IS NULL)
  )
);
CREATE INDEX "financial_transactions_userId_deletedAt_occurredAt_id_idx" ON "financial_transactions"("userId","deletedAt","occurredAt","id");
CREATE INDEX "financial_transactions_walletId_userId_occurredAt_idx" ON "financial_transactions"("walletId","userId","occurredAt");
CREATE INDEX "financial_transactions_destinationWalletId_userId_occurredAt_idx" ON "financial_transactions"("destinationWalletId","userId","occurredAt");
CREATE INDEX "financial_transactions_categoryId_userId_occurredAt_idx" ON "financial_transactions"("categoryId","userId","occurredAt");
CREATE TABLE "financial_operations" (
  "userId" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "key" UUID NOT NULL,
  "requestHash" VARCHAR(64) NOT NULL,
  "result" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("userId","key")
);
CREATE TABLE "financial_audits" (
  "id" UUID PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "entityId" UUID NOT NULL,
  "action" VARCHAR(40) NOT NULL,
  "before" JSONB,
  "after" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "financial_audits_userId_entityId_createdAt_idx" ON "financial_audits"("userId","entityId","createdAt");
ALTER TABLE "financial_transactions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "financial_operations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "financial_audits" ENABLE ROW LEVEL SECURITY;
-- No browser Data API policies. The server verifies identity and scopes every query.
