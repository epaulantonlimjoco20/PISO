import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { getDb } from "@/lib/db";
import { categorySuggestionFor } from "@/features/finance/category-suggestion-read";

describe.skipIf(process.env.PISO_RUN_DB_TESTS !== "1" || !process.env.DATABASE_URL)("PostgreSQL personal category suggestions", () => {
  const owners = [randomUUID(), randomUUID()]; const wallets = [randomUUID(), randomUUID()]; const categories = [randomUUID(), randomUUID()];
  beforeAll(async () => {
    const db = getDb();
    await db.user.createMany({ data: owners.map(id => ({ id, displayName: "Disposable category fixture" })) });
    for (let i = 0; i < 2; i++) {
      await db.wallet.create({ data: { id: wallets[i], userId: owners[i], name: "Cash", type: "CASH", openingBalanceCentavos: 10000n } });
      await db.category.create({ data: { id: categories[i], userId: owners[i], name: `Category ${i}`, isIncome: false } });
      await db.financialTransaction.createMany({ data: Array.from({ length: 3 }, () => ({ userId: owners[i], walletId: wallets[i], categoryId: categories[i], type: "EXPENSE" as const, amountCentavos: 100n, merchant: "Same sample merchant", occurredAt: new Date("2026-10-19T00:00:00Z") })) });
    }
  });
  afterAll(async () => {
    const db = getDb();
    await db.financialTransaction.deleteMany({ where: { userId: { in: owners } } });
    await db.user.deleteMany({ where: { id: { in: owners } } });
    await db.$disconnect();
  });
  it("only learns from each owner's history using the real Prisma/pg query", async () => {
    for (let i = 0; i < 2; i++) expect((await categorySuggestionFor(owners[i], " SAME sample merchant "))?.categoryId).toBe(categories[i]);
    expect(await categorySuggestionFor(randomUUID(), "Same sample merchant")).toBeNull();
  });
  it("does not post ledger events and immediately excludes archived categories", async () => {
    const db = getDb(); const before = await db.financialTransaction.count({ where: { userId: owners[0] } });
    await categorySuggestionFor(owners[0], "Same sample merchant"); expect(await db.financialTransaction.count({ where: { userId: owners[0] } })).toBe(before);
    await db.category.update({ where: { id: categories[0] }, data: { archivedAt: new Date() } });
    expect(await categorySuggestionFor(owners[0], "Same sample merchant")).toBeNull();
  });
});
