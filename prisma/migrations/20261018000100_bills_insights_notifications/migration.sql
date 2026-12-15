-- Additive Phase 6. Paid status derives from one unreversed payment, not a second cash balance.
CREATE UNIQUE INDEX "financial_transactions_id_userId_key" ON financial_transactions(id,"userId");
CREATE UNIQUE INDEX "reservations_id_userId_key" ON reservations(id,"userId");
CREATE TABLE bills (
 id UUID PRIMARY KEY, "userId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 "categoryId" UUID NOT NULL, "preferredWalletId" UUID NOT NULL, "reservationId" UUID UNIQUE,
 name VARCHAR(80) NOT NULL CHECK(length(trim(name))>0), "amountCentavos" BIGINT NOT NULL CHECK("amountCentavos" BETWEEN 1 AND 999999999999999),
 "firstDueDate" DATE NOT NULL, recurrence VARCHAR(12) NOT NULL CHECK(recurrence IN ('ONCE','WEEKLY','BIWEEKLY','MONTHLY','CUSTOM')),
 "customDates" DATE[] NOT NULL, "reminderDays" INTEGER NOT NULL DEFAULT 3 CHECK("reminderDays" BETWEEN 0 AND 30),
 "remindersEnabled" BOOLEAN NOT NULL DEFAULT true, note VARCHAR(500) NOT NULL DEFAULT '', "archivedAt" TIMESTAMP(3),
 version INTEGER NOT NULL DEFAULT 0 CHECK(version>=0), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
 UNIQUE(id,"userId"),
 FOREIGN KEY("categoryId","userId") REFERENCES categories(id,"userId") ON DELETE RESTRICT ON UPDATE RESTRICT,
 FOREIGN KEY("preferredWalletId","userId") REFERENCES wallets(id,"userId") ON DELETE RESTRICT ON UPDATE RESTRICT,
 FOREIGN KEY("reservationId","userId") REFERENCES reservations(id,"userId") ON DELETE RESTRICT ON UPDATE RESTRICT,
 CHECK ((recurrence='CUSTOM' AND cardinality("customDates") BETWEEN 1 AND 36) OR (recurrence<>'CUSTOM' AND cardinality("customDates")=0)),
 CHECK (array_position("customDates",NULL) IS NULL)
);
CREATE INDEX "bills_userId_archivedAt_id_idx" ON bills("userId","archivedAt",id);
CREATE UNIQUE INDEX "bills_reservationId_userId_key" ON bills("reservationId","userId");
CREATE TABLE bill_occurrences (
 id UUID PRIMARY KEY,"userId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,"billId" UUID NOT NULL,"dueDate" DATE NOT NULL,
 name VARCHAR(80) NOT NULL,"amountCentavos" BIGINT NOT NULL CHECK("amountCentavos" BETWEEN 1 AND 999999999999999),
 "categoryId" UUID NOT NULL,"preferredWalletId" UUID NOT NULL,note VARCHAR(500) NOT NULL DEFAULT '',
 "skippedAt" TIMESTAMP(3),"cancelledAt" TIMESTAMP(3),version INTEGER NOT NULL DEFAULT 0 CHECK(version>=0),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
 UNIQUE(id,"userId"),UNIQUE("billId","dueDate"),
 FOREIGN KEY("billId","userId") REFERENCES bills(id,"userId") ON DELETE RESTRICT ON UPDATE RESTRICT,
 FOREIGN KEY("categoryId","userId") REFERENCES categories(id,"userId") ON DELETE RESTRICT ON UPDATE RESTRICT,
 FOREIGN KEY("preferredWalletId","userId") REFERENCES wallets(id,"userId") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX "bill_occurrences_userId_dueDate_id_idx" ON bill_occurrences("userId","dueDate",id);
CREATE TABLE bill_payments (
 id UUID PRIMARY KEY,"userId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,"occurrenceId" UUID NOT NULL,"transactionId" UUID NOT NULL UNIQUE,
 "reservationId" UUID,"consumedCentavos" BIGINT NOT NULL DEFAULT 0 CHECK("consumedCentavos" BETWEEN 0 AND 999999999999999),
 "reversedAt" TIMESTAMP(3),"reversalReason" VARCHAR(500) NOT NULL DEFAULT '',"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY("occurrenceId","userId") REFERENCES bill_occurrences(id,"userId") ON DELETE RESTRICT ON UPDATE RESTRICT,
 FOREIGN KEY("transactionId","userId") REFERENCES financial_transactions(id,"userId") ON DELETE RESTRICT ON UPDATE RESTRICT,
 FOREIGN KEY("reservationId","userId") REFERENCES reservations(id,"userId") ON DELETE RESTRICT ON UPDATE RESTRICT,
 CHECK (("reservationId" IS NULL AND "consumedCentavos"=0) OR "reservationId" IS NOT NULL)
);
CREATE UNIQUE INDEX bill_payments_one_active_occurrence ON bill_payments("occurrenceId") WHERE "reversedAt" IS NULL;
CREATE UNIQUE INDEX "bill_payments_transactionId_userId_key" ON bill_payments("transactionId","userId");
CREATE INDEX "bill_payments_userId_occurrenceId_createdAt_idx" ON bill_payments("userId","occurrenceId","createdAt");
CREATE TABLE notifications (
 id UUID PRIMARY KEY,"userId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,key VARCHAR(180) NOT NULL,
 kind VARCHAR(24) NOT NULL CHECK(kind IN ('BILL_UPCOMING','BILL_OVERDUE','BUDGET','SAVINGS','ACCOUNT')),
 title VARCHAR(160) NOT NULL,body VARCHAR(500) NOT NULL,href VARCHAR(200) NOT NULL,
 "readAt" TIMESTAMP(3),"resolvedAt" TIMESTAMP(3),"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE("userId",key),CHECK(href LIKE '/app%' AND href NOT LIKE '//%')
);
CREATE INDEX "notifications_userId_readAt_createdAt_id_idx" ON notifications("userId","readAt","createdAt",id);
ALTER TABLE bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE bill_occurrences ENABLE ROW LEVEL SECURITY;
ALTER TABLE bill_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
