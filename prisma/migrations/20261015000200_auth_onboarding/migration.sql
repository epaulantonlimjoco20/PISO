-- Additive migration: preserves Phase 1 rows and defaults. Never reset the database.
CREATE TYPE "IncomeFrequency" AS ENUM ('WEEKLY','BIWEEKLY','SEMIMONTHLY','MONTHLY','IRREGULAR','MANUAL');
ALTER TABLE "wallets" ADD COLUMN "setupKey" VARCHAR(32);
CREATE UNIQUE INDEX "wallets_userId_setupKey_key" ON "wallets"("userId", "setupKey");

CREATE TABLE "onboarding_drafts" (
  "userId" UUID PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "payload" JSONB NOT NULL,
  "step" INTEGER NOT NULL DEFAULT 0 CHECK ("step" BETWEEN 0 AND 5),
  "version" INTEGER NOT NULL DEFAULT 0 CHECK ("version" >= 0),
  "completed" BOOLEAN NOT NULL DEFAULT false CHECK (NOT "completed" OR "step" = 5),
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE TABLE "income_schedules" (
  "userId" UUID PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "frequency" "IncomeFrequency" NOT NULL DEFAULT 'MANUAL',
  "expectedAmountCentavos" BIGINT CHECK ("expectedAmountCentavos" >= 0),
  "nextExpectedDate" DATE,
  "recurrenceDays" INTEGER[] NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "income_recurrence_days" CHECK (
    ("frequency" = 'SEMIMONTHLY' AND cardinality("recurrenceDays") = 2 AND array_position("recurrenceDays", NULL) IS NULL
      AND "recurrenceDays"[1] BETWEEN 1 AND 31 AND "recurrenceDays"[2] BETWEEN 1 AND 31
      AND "recurrenceDays"[1] < "recurrenceDays"[2])
    OR ("frequency" <> 'SEMIMONTHLY' AND cardinality("recurrenceDays") = 0)
  )
);
CREATE TABLE "setup_plans" (
  "userId" UUID PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "priorities" TEXT[] NOT NULL DEFAULT '{}',
  "periodStart" DATE,
  "periodEnd" DATE,
  "nextIncomeDate" DATE,
  "plannedExpenseName" VARCHAR(80),
  "plannedExpenseAmountCentavos" BIGINT CHECK ("plannedExpenseAmountCentavos" > 0),
  "savingsGoalName" VARCHAR(80),
  "savingsGoalTargetCentavos" BIGINT CHECK ("savingsGoalTargetCentavos" > 0),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CHECK (("periodStart" IS NULL AND "periodEnd" IS NULL) OR ("periodStart" IS NOT NULL AND "periodEnd" IS NOT NULL AND "periodEnd" >= "periodStart")),
  CHECK (("plannedExpenseName" IS NULL AND "plannedExpenseAmountCentavos" IS NULL) OR (length(trim("plannedExpenseName")) > 0 AND "plannedExpenseName" IS NOT NULL AND "plannedExpenseAmountCentavos" IS NOT NULL)),
  CHECK (("savingsGoalName" IS NULL AND "savingsGoalTargetCentavos" IS NULL) OR (length(trim("savingsGoalName")) > 0 AND "savingsGoalName" IS NOT NULL AND "savingsGoalTargetCentavos" IS NOT NULL))
);
CREATE TABLE "auth_throttles" (
  "key" VARCHAR(64) PRIMARY KEY,
  "availableAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "auth_throttles_availableAt_idx" ON "auth_throttles"("availableAt");
CREATE TABLE "recovery_grants" (
  "tokenHash" VARCHAR(64) PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "recovery_grants_expiresAt_idx" ON "recovery_grants"("expiresAt");

ALTER TABLE "onboarding_drafts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "income_schedules" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "setup_plans" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auth_throttles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "recovery_grants" ENABLE ROW LEVEL SECURITY;
-- No Data API policies: Prisma uses a trusted server role; services enforce ownership.
