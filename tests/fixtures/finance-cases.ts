import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { executeFinance } from "../../src/features/finance/engine.ts";
import { calculateBalance, FinanceError } from "../../src/features/finance/domain.ts";
import { addMoney, subtractMoney, MAX_MONEY, validateMoneyAmount, formatCentavos } from "../../src/lib/money/index.ts";
import { memoryFinance, ownerA, ownerB } from "./finance-memory.ts";

export function registerFinanceCases(test: (name: string, fn: () => void | Promise<void>) => unknown) {
  const fixture = async () => {
    const memory = memoryFinance();
    const run = (input: Record<string, unknown>, owner: string | null = ownerA) => executeFinance(memory.repository, owner, { key: randomUUID(), ...input }, "2026-10-15");
    const wallet = async (name: string, openingBalance: string, owner = ownerA) => (await run({ action: "wallet.create", name, type: "CASH", openingBalance, includeInSpendable: true }, owner)).id;
    const cash = await wallet("Cash", "2000"); const gcash = await wallet("GCash", "500");
    const income = memory.state().categories.find(row => row.userId === ownerA && row.isIncome)!.id;
    const expense = memory.state().categories.find(row => row.userId === ownerA && !row.isIncome)!.id;
    const entry = (type: string, amount: string, extra: Record<string, unknown> = {}) => ({ action: "transaction.create", type, amount, walletId: cash, destinationWalletId: gcash, categoryId: type === "INCOME" ? income : expense, occurredAt: "2026-10-15", ...extra });
    const balance = (id: string) => calculateBalance(memory.state().wallets.find(row => row.id === id)!, memory.state().entries);
    return { memory, run, wallet, cash, gcash, income, expense, entry, balance };
  };
  test("finance money helpers reject invalid/zero amounts and detect bigint overflow", () => {
    assert.equal(formatCentavos(-123456n), "-1234.56"); assert.equal(addMoney(29n, 1n), 30n); assert.equal(subtractMoney(100n, 29n), 71n);
    for (const value of ["0", "-1", "1.234", "NaN", "Infinity", "1e4", "10000000000000", 100]) assert.throws(() => validateMoneyAmount(value));
    assert.throws(() => addMoney(MAX_MONEY, 1n)); assert.throws(() => subtractMoney(-MAX_MONEY, 1n));
  });
  test("multiple wallet opening balances are not income and immutable after creation", async () => {
    const f = await fixture(); assert.equal(f.balance(f.cash), 200000n); assert.equal(f.memory.state().entries.length, 0);
    await assert.rejects(f.run({ action: "wallet.update", id: f.cash, version: 0, name: "Cash", type: "BANK", includeInSpendable: true, openingBalance: "9000" }));
  });
  test("income and expenses change exact derived balances", async () => {
    const f = await fixture(); await f.run(f.entry("INCOME", "1500")); await f.run(f.entry("EXPENSE", "145.29"));
    assert.equal(f.balance(f.cash), 335471n); assert.equal(f.memory.state().audits.filter(row => row.action === "transaction.create").length, 2);
  });
  test("atomic transfers preserve all-wallet funds and never become income/expenses", async () => {
    const f = await fixture(); await f.run(f.entry("TRANSFER", "400"));
    assert.equal(f.balance(f.cash), 160000n); assert.equal(f.balance(f.gcash), 90000n); assert.equal(f.balance(f.cash) + f.balance(f.gcash), 250000n);
    assert.equal(f.memory.state().entries[0].categoryId, null); assert.equal(f.memory.state().entries[0].type, "TRANSFER");
  });
  test("insufficient expense and transfer roll back all records", async () => {
    const f = await fixture(); for (const type of ["EXPENSE", "TRANSFER"]) await assert.rejects(f.run(f.entry(type, "2001")));
    assert.equal(f.memory.state().entries.length, 0); assert.equal(f.balance(f.cash), 200000n);
  });
  test("concurrent transfers cannot overdraw a source", async () => {
    const f = await fixture(); const results = await Promise.allSettled([f.run(f.entry("TRANSFER", "1500")), f.run(f.entry("TRANSFER", "1500"))]);
    assert.equal(results.filter(row => row.status === "fulfilled").length, 1); assert.equal(f.balance(f.cash), 50000n); assert.equal(f.balance(f.cash) + f.balance(f.gcash), 250000n);
  });
  test("duplicate transfer keys replay one result while changed payloads conflict", async () => {
    const f = await fixture(); const input = { ...f.entry("TRANSFER", "400"), key: randomUUID() };
    const results = await Promise.all([f.run(input), f.run(input)]); assert.deepEqual(results[0], results[1]); assert.equal(f.memory.state().entries.length, 1);
    await assert.rejects(f.run({ ...input, amount: "401" }), (error: unknown) => error instanceof FinanceError && error.status === 409);
  });
  test("same-wallet transfers, wrong category types and future dates are rejected", async () => {
    const f = await fixture(); await assert.rejects(f.run(f.entry("TRANSFER", "10", { destinationWalletId: f.cash })));
    await assert.rejects(f.run(f.entry("EXPENSE", "10", { categoryId: f.income })));
    await assert.rejects(f.run(f.entry("INCOME", "10", { occurredAt: "2026-10-16" })));
  });
  test("editing moves transaction effects to a different wallet without duplicating money", async () => {
    const f = await fixture(); const row = await f.run(f.entry("EXPENSE", "145"));
    await f.run({ ...f.entry("EXPENSE", "100"), action: "transaction.update", id: row.id, version: 0, walletId: f.gcash });
    assert.equal(f.balance(f.cash), 200000n); assert.equal(f.balance(f.gcash), 40000n); assert.equal(f.memory.state().entries.length, 1);
  });
  test("transfer edits update both legs and deletion removes both effects", async () => {
    const f = await fixture(); const row = await f.run(f.entry("TRANSFER", "400"));
    await f.run({ ...f.entry("TRANSFER", "200"), action: "transaction.update", id: row.id, version: 0 });
    assert.equal(f.balance(f.cash), 180000n); assert.equal(f.balance(f.gcash), 70000n);
    await f.run({ action: "transaction.delete", id: row.id, version: 1 }); assert.equal(f.balance(f.cash), 200000n); assert.equal(f.balance(f.gcash), 50000n);
    assert.ok(f.memory.state().entries[0].deletedAt); assert.equal(f.memory.state().audits.filter(audit => audit.entityId === row.id).length, 3);
  });
  test("deleting credited income or a transfer is blocked if later spending needs it", async () => {
    const f = await fixture(); const row = await f.run(f.entry("INCOME", "1000")); await f.run(f.entry("EXPENSE", "2500"));
    await assert.rejects(f.run({ action: "transaction.delete", id: row.id, version: 0 })); assert.equal(f.balance(f.cash), 50000n);
    const transfer = await f.run(f.entry("TRANSFER", "500")); await f.run(f.entry("EXPENSE", "800", { walletId: f.gcash }));
    await assert.rejects(f.run({ action: "transaction.delete", id: transfer.id, version: 0 }));
  });
  test("backdated expenses cannot use income from a later calendar day", async () => {
    const f = await fixture(); await f.run(f.entry("INCOME", "1000"));
    await assert.rejects(f.run(f.entry("EXPENSE", "2500", { occurredAt: "2026-10-14" })));
    assert.equal(f.balance(f.cash), 300000n);
  });
  test("reconciliation records a signed adjustment and rejects a stale confirmation", async () => {
    const f = await fixture(); const row = await f.run({ action: "reconcile", walletId: f.cash, targetBalance: "1850", expectedBalanceCentavos: "200000", reason: "Cash count" });
    const adjustment = f.memory.state().entries.find(entry => entry.id === row.id)!;
    assert.equal(adjustment.amountCentavos, -15000n); assert.equal(adjustment.previousBalanceCentavos, 200000n); assert.equal(adjustment.targetBalanceCentavos, 185000n); assert.equal(f.balance(f.cash), 185000n);
    await assert.rejects(f.run({ action: "reconcile", walletId: f.cash, targetBalance: "1800", expectedBalanceCentavos: "200000" }));
    await assert.rejects(f.run({ action: "transaction.delete", id: row.id, version: 0 }));
  });
  test("archived wallets preserve history and cannot receive new entries until restored", async () => {
    const f = await fixture(); await f.run(f.entry("INCOME", "5")); await f.run({ action: "wallet.archive", id: f.cash, version: 0 });
    await assert.rejects(f.run(f.entry("INCOME", "10"))); assert.equal(f.balance(f.cash), 200500n);
    await f.run({ action: "wallet.restore", id: f.cash, version: 1 }); await f.run(f.entry("INCOME", "10")); assert.equal(f.balance(f.cash), 201500n);
  });
  test("custom category creation/edit/archive preserves its transaction type", async () => {
    const f = await fixture(); const category = await f.run({ action: "category.create", name: "Pets", isIncome: false, icon: "tag", color: "coral" });
    await f.run({ action: "category.update", id: category.id, version: 0, name: "Pet care", isIncome: false, icon: "tag", color: "green" });
    await assert.rejects(f.run({ action: "category.update", id: category.id, version: 1, name: "Pet care", isIncome: true }));
    await f.run({ action: "category.archive", id: category.id, version: 1 }); await assert.rejects(f.run(f.entry("EXPENSE", "1", { categoryId: category.id })));
  });
  test("unauthenticated and cross-account wallet/category/entry access is rejected", async () => {
    const f = await fixture(); const foreign = await f.wallet("Bea", "100", ownerB);
    await assert.rejects(f.run(f.entry("INCOME", "1"), null)); await assert.rejects(f.run(f.entry("INCOME", "1", { walletId: foreign })));
    await assert.rejects(f.run(f.entry("TRANSFER", "1", { destinationWalletId: foreign })));
    const foreignCategory = f.memory.state().categories.find(row => row.userId === ownerB)!.id;
    await assert.rejects(f.run(f.entry("EXPENSE", "1", { categoryId: foreignCategory })));
    const row = await f.run(f.entry("EXPENSE", "1")); await assert.rejects(f.run({ action: "transaction.delete", id: row.id, version: 0 }, ownerB));
    await f.run(f.entry("INCOME", "1", { userId: ownerB })); assert.equal(f.memory.state().entries.at(-1)?.userId, ownerA);
  });
  test("database failure rolls back financial writes, audits and idempotency result", async () => {
    const f = await fixture(); const before = structuredClone(f.memory.state()); f.memory.fail();
    await assert.rejects(f.run(f.entry("TRANSFER", "1"))); assert.deepEqual(f.memory.state(), before);
  });
  test("stale edits cannot replace a newer wallet name", async () => {
    const f = await fixture(); await f.run({ action: "wallet.update", id: f.cash, version: 0, name: "Pocket", type: "CASH", includeInSpendable: true });
    await assert.rejects(f.run({ action: "wallet.update", id: f.cash, version: 0, name: "Stale", type: "CASH", includeInSpendable: true }));
    assert.equal(f.memory.state().wallets.find(row => row.id === f.cash)?.name, "Pocket");
  });
}
