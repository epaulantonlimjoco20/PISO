-- Additive Phase 4 migration: no ledger rows or opening balances are rewritten.
CREATE TABLE "budget_cycles" (
  "id" UUID PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" VARCHAR(80) NOT NULL CHECK (length(trim("name")) > 0),
  "startDate" DATE NOT NULL,
  "endDate" DATE NOT NULL,
  "closedAt" TIMESTAMP(3),
  "closingSnapshot" JSONB,
  "version" INTEGER NOT NULL DEFAULT 0 CHECK ("version" >= 0),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  UNIQUE ("id", "userId"),
  CHECK ("endDate" >= "startDate" AND "endDate" - "startDate" <= 365),
  CHECK (("closedAt" IS NULL) = ("closingSnapshot" IS NULL))
);
-- An expired or scheduled cycle must also be explicitly closed/restarted.
CREATE UNIQUE INDEX "budget_cycles_one_open_per_owner" ON "budget_cycles"("userId") WHERE "closedAt" IS NULL;
CREATE INDEX "budget_cycles_userId_createdAt_id_idx" ON "budget_cycles"("userId","createdAt","id");
CREATE TABLE "budget_cycle_wallets" (
  "cycleId" UUID NOT NULL,
  "walletId" UUID NOT NULL,
  "userId" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  PRIMARY KEY ("cycleId", "walletId"),
  FOREIGN KEY ("cycleId","userId") REFERENCES "budget_cycles"("id","userId") ON DELETE CASCADE ON UPDATE RESTRICT,
  FOREIGN KEY ("walletId","userId") REFERENCES "wallets"("id","userId") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX "budget_cycle_wallets_userId_walletId_idx" ON "budget_cycle_wallets"("userId","walletId");
CREATE TABLE "reservations" (
  "id" UUID PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "walletId" UUID NOT NULL,
  "name" VARCHAR(80) NOT NULL CHECK (length(trim("name")) > 0),
  "amountCentavos" BIGINT NOT NULL CHECK ("amountCentavos" BETWEEN 1 AND 999999999999999),
  "fundedCentavos" BIGINT NOT NULL DEFAULT 0,
  "dueDate" DATE,
  "note" VARCHAR(500) NOT NULL DEFAULT '',
  "releasedAt" TIMESTAMP(3),
  "version" INTEGER NOT NULL DEFAULT 0 CHECK ("version" >= 0),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  FOREIGN KEY ("walletId","userId") REFERENCES "wallets"("id","userId") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CHECK ("fundedCentavos" BETWEEN 0 AND "amountCentavos")
);
CREATE INDEX "reservations_userId_releasedAt_dueDate_id_idx" ON "reservations"("userId","releasedAt","dueDate","id");
CREATE INDEX "reservations_walletId_userId_releasedAt_idx" ON "reservations"("walletId","userId","releasedAt");
ALTER TABLE "budget_cycles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "budget_cycle_wallets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "reservations" ENABLE ROW LEVEL SECURITY;
-- No browser-role policies. Cross-row funding capacity is checked while holding the shared owner lock.
