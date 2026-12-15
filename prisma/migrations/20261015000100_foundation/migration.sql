-- Phase 1 identity and setup foundation only. No transaction/ledger tables yet.
CREATE TYPE "Theme" AS ENUM ('LIGHT', 'DARK', 'SYSTEM');
CREATE TYPE "WalletType" AS ENUM ('CASH', 'EWALLET', 'BANK', 'SAVINGS', 'CUSTOM');

CREATE TABLE "users" (
  "id" UUID PRIMARY KEY,
  "displayName" VARCHAR(80) NOT NULL CHECK (length(trim("displayName")) > 0),
  "onboardedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE TABLE "user_preferences" (
  "userId" UUID PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "currency" CHAR(3) NOT NULL DEFAULT 'PHP' CHECK ("currency" = 'PHP'),
  "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Manila',
  "language" VARCHAR(10) NOT NULL DEFAULT 'en' CHECK ("language" = 'en'),
  "theme" "Theme" NOT NULL DEFAULT 'LIGHT',
  "hideBalances" BOOLEAN NOT NULL DEFAULT false,
  "billNotifications" BOOLEAN NOT NULL DEFAULT true,
  "budgetNotifications" BOOLEAN NOT NULL DEFAULT true,
  "milestoneNotifications" BOOLEAN NOT NULL DEFAULT true,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE TABLE "wallets" (
  "id" UUID PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" VARCHAR(80) NOT NULL CHECK (length(trim("name")) > 0),
  "type" "WalletType" NOT NULL,
  "openingBalanceCentavos" BIGINT NOT NULL DEFAULT 0,
  "includeInSpendable" BOOLEAN NOT NULL DEFAULT true,
  "archivedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "wallets_id_userId_key" UNIQUE ("id", "userId")
);
CREATE INDEX "wallets_userId_archivedAt_idx" ON "wallets"("userId", "archivedAt");
CREATE TABLE "categories" (
  "id" UUID PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" VARCHAR(80) NOT NULL CHECK (length(trim("name")) > 0),
  "isIncome" BOOLEAN NOT NULL DEFAULT false,
  "archivedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "categories_userId_name_isIncome_key" UNIQUE ("userId", "name", "isIncome"),
  CONSTRAINT "categories_id_userId_key" UNIQUE ("id", "userId")
);

-- Defense in depth: browser Supabase roles cannot query Prisma-owned tables.
-- The trusted server connection must still scope EVERY query by authenticated user ID.
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_preferences" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "wallets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "categories" ENABLE ROW LEVEL SECURITY;
