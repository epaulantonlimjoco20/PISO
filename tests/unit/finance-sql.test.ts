// @vitest-environment node
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { balanceSql, solvencySql, walletBalancesSql } from "@/features/finance/sql";

const db = new PGlite();
const originalOwner = randomUUID(); const originalWallet = randomUUID();
beforeAll(async () => {
  await db.exec(readFileSync("prisma/migrations/20261015000100_foundation/migration.sql", "utf8"));
  await db.query('INSERT INTO users (id,"displayName","updatedAt") VALUES ($1,\'Preserved profile\',NOW())', [originalOwner]);
  await db.query('INSERT INTO wallets (id,"userId",name,type,"openingBalanceCentavos","updatedAt") VALUES ($1,$2,\'Existing wallet\',\'CASH\',123456,NOW())', [originalWallet, originalOwner]);
  await db.exec(readFileSync("prisma/migrations/20261015000200_auth_onboarding/migration.sql", "utf8"));
  await db.exec(readFileSync("prisma/migrations/20261015000300_financial_engine/migration.sql", "utf8"));
}, 30000);
afterAll(async () => { await db.close(); });
async function fixture() {
  const owner = randomUUID(); const foreign = randomUUID(); const cash = randomUUID(); const gcash = randomUUID(); const category = randomUUID();
  await db.query('INSERT INTO users (id,"displayName","updatedAt") VALUES ($1,\'Ana\',NOW()),($2,\'Bea\',NOW())', [owner, foreign]);
  await db.query('INSERT INTO wallets (id,"userId",name,type,"openingBalanceCentavos","updatedAt") VALUES ($1,$3,\'Cash\',\'CASH\',200000,NOW()),($2,$3,\'GCash\',\'EWALLET\',50000,NOW())', [cash, gcash, owner]);
  await db.query('INSERT INTO categories (id,"userId",name,"isIncome") VALUES ($1,$2,\'Food\',false)', [category, owner]);
  const add = async (type: string, amount: string, day = "2026-10-15", wallet = cash, user = owner) => {
    const id = randomUUID();
    await db.query('INSERT INTO financial_transactions (id,"userId","walletId","destinationWalletId","categoryId",type,"amountCentavos","occurredAt","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())', [id, user, wallet, type === "TRANSFER" ? gcash : null, type === "TRANSFER" ? null : category, type, amount, day]); return id;
  };
  const balance = async (wallet: string) => { const query = balanceSql(owner, wallet); return String((await db.query<{ balance: string }>(query.text, query.values)).rows[0].balance); };
  return { owner, foreign, cash, gcash, category, add, balance };
}
it("applies all three real SQL migrations without deleting Phase 1 records", async () => {
  const result = await db.query<{ name: string; openingBalanceCentavos: string }>('SELECT name,"openingBalanceCentavos" FROM wallets WHERE id=$1', [originalWallet]);
  expect(result.rows[0].name).toBe("Existing wallet"); expect(String(result.rows[0].openingBalanceCentavos)).toBe("123456");
});
it("production SQL derives exact income, expense and transfer balances", async () => {
  const f = await fixture(); await f.add("INCOME", "150000"); await f.add("EXPENSE", "14529"); await f.add("TRANSFER", "40000");
  expect(await f.balance(f.cash)).toBe("295471"); expect(await f.balance(f.gcash)).toBe("90000");
  const query = walletBalancesSql(f.owner); const rows = (await db.query<{ id: string; balance: string }>(query.text, query.values)).rows;
  expect(rows).toHaveLength(2); expect(rows.reduce((sum, row) => sum + BigInt(row.balance), 0n)).toBe(385471n);
});
it("composite database foreign keys reject a cross-account wallet", async () => {
  const f = await fixture(); await expect(f.add("EXPENSE", "1", "2026-10-15", f.cash, f.foreign)).rejects.toThrow(/foreign key/i);
  const query = walletBalancesSql(f.foreign); expect((await db.query(query.text, query.values)).rows).toHaveLength(0);
});
it("database checks reject malformed transfer legs, zero money and invalid adjustments", async () => {
  const f = await fixture(); await expect(f.add("EXPENSE", "0")).rejects.toThrow(/check constraint/i);
  await expect(f.add("TRANSFER", "1", "2026-10-15", f.gcash)).rejects.toThrow(/check constraint/i);
  await expect(f.add("EXPENSE", "1000000000000000")).rejects.toThrow(/check constraint/i);
});
it("production window query catches a backdated shortfall despite a positive current balance", async () => {
  const f = await fixture(); await f.add("INCOME", "100000"); await f.add("EXPENSE", "250000", "2026-10-14");
  expect(await f.balance(f.cash)).toBe("50000"); const query = solvencySql(f.owner, [f.cash, f.gcash]);
  expect((await db.query<{ id: string }>(query.text, query.values)).rows.map(row => row.id)).toEqual([f.cash]);
});
it("editing and soft deleting one transfer changes both derived wallet effects", async () => {
  const f = await fixture(); const id = await f.add("TRANSFER", "40000");
  await db.query('UPDATE financial_transactions SET "amountCentavos"=20000 WHERE id=$1', [id]);
  expect(await f.balance(f.cash)).toBe("180000"); expect(await f.balance(f.gcash)).toBe("70000");
  await db.query('UPDATE financial_transactions SET "deletedAt"=NOW() WHERE id=$1', [id]);
  expect(await f.balance(f.cash)).toBe("200000"); expect(await f.balance(f.gcash)).toBe("50000");
});
it("SQL reconciliation is a signed permanent adjustment outside ordinary cash flow", async () => {
  const f = await fixture(); const id = randomUUID();
  await db.query('INSERT INTO financial_transactions (id,"userId","walletId",type,"amountCentavos","occurredAt","previousBalanceCentavos","targetBalanceCentavos","updatedAt") VALUES ($1,$2,$3,\'ADJUSTMENT\',-15000,\'2026-10-15\',200000,185000,NOW())', [id, f.owner, f.cash]);
  expect(await f.balance(f.cash)).toBe("185000");
  await expect(db.query('UPDATE financial_transactions SET "deletedAt"=NOW() WHERE id=$1', [id])).rejects.toThrow(/check constraint/i);
  const totals = await db.query<{ sum: string | null }>('SELECT SUM("amountCentavos") FROM financial_transactions WHERE "userId"=$1 AND type IN (\'INCOME\',\'EXPENSE\')', [f.owner]); expect(totals.rows[0].sum).toBeNull();
});
it("browser roles cannot read or insert app-owned financial rows under RLS", async () => {
  await db.exec('CREATE ROLE piso_browser NOLOGIN; GRANT USAGE ON SCHEMA public TO piso_browser; GRANT SELECT,INSERT ON ALL TABLES IN SCHEMA public TO piso_browser; SET ROLE piso_browser;');
  try {
    expect((await db.query('SELECT * FROM financial_transactions')).rows).toHaveLength(0);
    await expect(db.query('INSERT INTO financial_operations ("userId",key,"requestHash",result) VALUES ($1,$2,\'test\',\'{}\')', [originalOwner, randomUUID()])).rejects.toThrow(/row-level security/i);
  } finally { await db.exec("RESET ROLE;"); }
});
