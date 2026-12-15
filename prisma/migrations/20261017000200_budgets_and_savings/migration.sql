-- Additive Phase 5: goals reuse the existing reservation balance, never a second cash ledger.
CREATE TABLE "category_budgets" (
 "id" UUID PRIMARY KEY, "userId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 "categoryId" UUID NOT NULL, "name" VARCHAR(80) NOT NULL CHECK(length(trim(name)) > 0),
 "frequency" VARCHAR(10) NOT NULL CHECK (frequency IN ('WEEKLY','MONTHLY','CUSTOM')),
 "startDate" DATE NOT NULL, "endDate" DATE NOT NULL,
 "limitCentavos" BIGINT NOT NULL CHECK ("limitCentavos" BETWEEN 1 AND 999999999999999),
 "thresholds" INTEGER[] NOT NULL DEFAULT ARRAY[50,75,90,100,101],
 "notificationsEnabled" BOOLEAN NOT NULL DEFAULT true, "archivedAt" TIMESTAMP(3),
 "version" INTEGER NOT NULL DEFAULT 0 CHECK(version >= 0),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 UNIQUE(id,"userId"),
 FOREIGN KEY("categoryId","userId") REFERENCES categories(id,"userId") ON DELETE RESTRICT ON UPDATE RESTRICT,
 CHECK ("endDate" >= "startDate" AND "endDate" - "startDate" <= 365),
 CHECK ((frequency <> 'WEEKLY' OR "endDate" = "startDate" + 6)
   AND (frequency <> 'MONTHLY' OR (EXTRACT(DAY FROM "startDate") = 1 AND "endDate" = ("startDate" + INTERVAL '1 month' - INTERVAL '1 day')::date))),
 CHECK (thresholds <@ ARRAY[50,75,90,100,101] AND array_position(thresholds,NULL) IS NULL)
);
CREATE INDEX "category_budgets_userId_archivedAt_endDate_id_idx" ON category_budgets("userId","archivedAt","endDate",id);
CREATE INDEX "category_budgets_categoryId_userId_startDate_endDate_idx" ON category_budgets("categoryId","userId","startDate","endDate");
CREATE TABLE "budget_warnings" (
 "id" UUID PRIMARY KEY, "userId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 "budgetId" UUID NOT NULL, "periodStart" DATE NOT NULL, "periodEnd" DATE NOT NULL,
 "threshold" INTEGER NOT NULL CHECK(threshold IN (50,75,90,100,101)),
 "dismissedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY("budgetId","userId") REFERENCES category_budgets(id,"userId") ON DELETE CASCADE ON UPDATE RESTRICT,
 UNIQUE("budgetId","periodStart","periodEnd",threshold), CHECK("periodEnd" >= "periodStart")
);
CREATE INDEX "budget_warnings_userId_dismissedAt_createdAt_idx" ON budget_warnings("userId","dismissedAt","createdAt");
CREATE TABLE "savings_goals" (
 "id" UUID PRIMARY KEY, "userId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 "name" VARCHAR(80) NOT NULL CHECK(length(trim(name)) > 0),
 "targetCentavos" BIGINT NOT NULL CHECK("targetCentavos" BETWEEN 1 AND 999999999999999),
 "targetDate" DATE, "cadence" VARCHAR(10) NOT NULL DEFAULT 'MONTHLY' CHECK(cadence IN ('WEEKLY','MONTHLY')),
 "completedAt" TIMESTAMP(3), "archivedAt" TIMESTAMP(3), "version" INTEGER NOT NULL DEFAULT 0 CHECK(version >= 0),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 UNIQUE(id,"userId")
);
CREATE INDEX "savings_goals_userId_archivedAt_targetDate_id_idx" ON savings_goals("userId","archivedAt","targetDate",id);
ALTER TABLE reservations ADD COLUMN "goalId" UUID;
ALTER TABLE reservations ADD CONSTRAINT reservations_goal_owner_fk FOREIGN KEY("goalId","userId") REFERENCES savings_goals(id,"userId") ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE UNIQUE INDEX "reservations_id_goalId_userId_key" ON reservations(id,"goalId","userId");
CREATE UNIQUE INDEX "reservations_goalId_walletId_key" ON reservations("goalId","walletId");
CREATE TABLE "savings_contributions" (
 "id" UUID PRIMARY KEY, "userId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 "goalId" UUID NOT NULL, "reservationId" UUID NOT NULL,
 "direction" VARCHAR(10) NOT NULL CHECK(direction IN ('ALLOCATE','WITHDRAW')),
 "amountCentavos" BIGINT NOT NULL CHECK("amountCentavos" BETWEEN 1 AND 999999999999999),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY("goalId","userId") REFERENCES savings_goals(id,"userId") ON DELETE RESTRICT ON UPDATE RESTRICT,
 FOREIGN KEY("reservationId","goalId","userId") REFERENCES reservations(id,"goalId","userId") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX "savings_contributions_userId_goalId_createdAt_id_idx" ON savings_contributions("userId","goalId","createdAt",id);
ALTER TABLE category_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE budget_warnings ENABLE ROW LEVEL SECURITY;
ALTER TABLE savings_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE savings_contributions ENABLE ROW LEVEL SECURITY;
-- Capacity/overlapping category periods use the shared owner lock. Browser access remains denied.
