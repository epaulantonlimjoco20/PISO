import { randomUUID } from "node:crypto";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { getDb } from "@/lib/db";
import { executeFinance } from "@/features/finance/engine";
import { financeRepository } from "@/features/finance/repository";
import { balanceSql } from "@/features/finance/sql";

describe.skipIf(process.env.PISO_RUN_DB_TESTS !== "1" || !process.env.DATABASE_URL)("real PostgreSQL finance transactions and row locks", () => {
  let owners: string[] = []; let cash = ""; let gcash = ""; let income = ""; let expense = "";
  const run = (input: Record<string, unknown>, owner = owners[0]) => executeFinance(financeRepository, owner, { key: randomUUID(), ...input }, "2026-10-15");
  const entry = (type: string, amount: string, extra: Record<string, unknown> = {}) => ({ action: "transaction.create", type, amount, walletId: cash, destinationWalletId: gcash, categoryId: type === "INCOME" ? income : expense, occurredAt: "2026-10-15", ...extra });
  const balance = async (wallet: string) => (await getDb().$queryRaw<Array<{ balance: bigint }>>(balanceSql(owners[0], wallet)))[0].balance;
  beforeEach(async () => {
    owners = [randomUUID(), randomUUID()]; const db = getDb();
    await db.user.createMany({ data: owners.map(id => ({ id, displayName: "Finance integration fixture", onboardedAt: new Date() })) });
    cash = (await run({ action: "wallet.create", name: "Cash", type: "CASH", openingBalance: "2000", includeInSpendable: true })).id;
    gcash = (await run({ action: "wallet.create", name: "GCash", type: "EWALLET", openingBalance: "500", includeInSpendable: true })).id;
    income = (await run({ action: "category.create", name: "Salary", isIncome: true })).id;
    expense = (await run({ action: "category.create", name: "Food", isIncome: false })).id;
  });
  afterEach(async () => {
    const db = getDb(); const where = { userId: { in: owners } };
    await db.financialTransaction.deleteMany({ where }); await db.financialAudit.deleteMany({ where }); await db.financialOperation.deleteMany({ where });
    await db.user.deleteMany({ where: { id: { in: owners } } });
  });
  it("records income and expense with exact balances", async () => {
    await run(entry("INCOME", "1500")); await run(entry("EXPENSE", "145.29")); expect(await balance(cash)).toBe(335471n);
  });
  it("serializes concurrent debits so only one can spend the remaining funds", async () => {
    const results = await Promise.allSettled([run(entry("TRANSFER", "1500")), run(entry("TRANSFER", "1500"))]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1); expect(await balance(cash)).toBe(50000n); expect(await balance(cash) + await balance(gcash)).toBe(250000n);
  });
  it("replays one transfer result under concurrent duplicate submissions", async () => {
    const input = { ...entry("TRANSFER", "400"), key: randomUUID() }; const results = await Promise.all([run(input), run(input)]);
    expect(results[0].id).toBe(results[1].id); expect(await getDb().financialTransaction.count({ where: { userId: owners[0] } })).toBe(1);
  });
  it("edits, moves and soft deletes transaction effects atomically", async () => {
    const result = await run(entry("EXPENSE", "100")); await run({ ...entry("EXPENSE", "200"), action: "transaction.update", id: result.id, version: 0, walletId: gcash });
    expect(await balance(cash)).toBe(200000n); expect(await balance(gcash)).toBe(30000n);
    await run({ action: "transaction.delete", id: result.id, version: 1 }); expect(await balance(gcash)).toBe(50000n);
  });
  it("rejects backdated overdrafts without leaving an entry or audit", async () => {
    await run(entry("INCOME", "1000")); await expect(run(entry("EXPENSE", "2500", { occurredAt: "2026-10-14" }))).rejects.toThrow();
    expect(await getDb().financialTransaction.count({ where: { userId: owners[0] } })).toBe(1); expect(await balance(cash)).toBe(300000n);
  });
  it("archives/restores a wallet while preserving its ledger", async () => {
    await run(entry("INCOME", "1")); await run({ action: "wallet.archive", id: cash, version: 0 }); await expect(run(entry("EXPENSE", "1"))).rejects.toThrow();
    await run({ action: "wallet.restore", id: cash, version: 1 }); expect(await balance(cash)).toBe(200100n);
  });
  it("records reconciliation without ordinary income or expenses", async () => {
    await run({ action: "reconcile", walletId: cash, targetBalance: "1850", expectedBalanceCentavos: "200000", reason: "Cash count" });
    expect(await balance(cash)).toBe(185000n); const rows = await getDb().financialTransaction.findMany({ where: { userId: owners[0] } }); expect(rows[0].type).toBe("ADJUSTMENT");
  });
  it("rejects foreign wallets and transactions even with a supplied owner ID", async () => {
    await expect(run(entry("EXPENSE", "1", { userId: owners[0] }), owners[1])).rejects.toThrow();
    const result = await run(entry("EXPENSE", "1")); await expect(run({ action: "transaction.delete", id: result.id, version: 0 }, owners[1])).rejects.toThrow();
  });
});
