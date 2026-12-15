// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { categorySuggestionSql } from "@/features/finance/category-suggestion-read";
import { suggestCategory, type CategorySample } from "@/features/finance/category-suggestions";
import { balanceSql } from "@/features/finance/sql";
const db = new PGlite();
beforeAll(async () => { for (const name of readdirSync("prisma/migrations").filter(name => /^20/.test(name)).sort()) await db.exec(readFileSync(`prisma/migrations/${name}/migration.sql`, "utf8")); }, 30000);
afterAll(async () => db.close());
async function fixture() {
  const owner = randomUUID(), wallet = randomUUID(), food = randomUUID(), other = randomUUID();
  await db.query('INSERT INTO users(id,"displayName","updatedAt") VALUES($1,\'Suggestion fixture\',NOW())', [owner]);
  await db.query('INSERT INTO wallets(id,"userId",name,type,"openingBalanceCentavos","updatedAt") VALUES($1,$2,\'Cash\',\'CASH\',100000,NOW())', [wallet, owner]);
  await db.query('INSERT INTO categories(id,"userId",name,"isIncome") VALUES($1,$3,\'Food\',false),($2,$3,\'Other\',false)', [food, other, owner]);
  const add = async (category = food, merchant = "Cafe 7", day = "2026-10-19", type = "EXPENSE") => {
    const id = randomUUID(); await db.query('INSERT INTO financial_transactions(id,"userId","walletId","categoryId",type,"amountCentavos",merchant,"occurredAt","updatedAt") VALUES($1,$2,$3,$4,$5,100,$6,$7,NOW())', [id, owner, wallet, category, type, merchant, day]); return id;
  };
  const read = async () => { const sql = categorySuggestionSql(owner); return (await db.query<CategorySample>(sql.text, sql.values)).rows; };
  const balance = async () => { const sql = balanceSql(owner, wallet); return String((await db.query<{ balance: string }>(sql.text, sql.values)).rows[0].balance); };
  return { owner, food, other, add, read, balance };
}
it("uses actual production SQL to isolate two owners and never changes balances or ledger counts", async () => {
  const a = await fixture(), b = await fixture();
  for (let i = 0; i < 3; i++) { await a.add(); await b.add(b.other); }
  const before = await a.balance(), rows = await a.read();
  expect(suggestCategory("Cafe 7", rows)?.categoryId).toBe(a.food); expect(suggestCategory("Cafe 7", await b.read())?.categoryId).toBe(b.other);
  expect(rows.every(row => row.categoryId === a.food)).toBe(true);
  expect(Object.keys(rows[0]).sort()).toEqual(["categoryId", "categoryName", "merchant"]);
  expect(await a.balance()).toBe(before); expect((await db.query<{ count: number }>('SELECT COUNT(*)::int AS count FROM financial_transactions WHERE "userId"=$1', [a.owner])).rows[0].count).toBe(3);
});
it("reflects corrections, deletion, category renaming/archive and excludes income categories", async () => {
  const f = await fixture(), id = await f.add(); await f.add(); await f.add();
  await db.query('UPDATE categories SET name=\'Renamed food\' WHERE id=$1', [f.food]); expect(suggestCategory("Cafe 7", await f.read())?.categoryName).toBe("Renamed food");
  await db.query('UPDATE financial_transactions SET "deletedAt"=NOW() WHERE id=$1', [id]); expect(suggestCategory("Cafe 7", await f.read())).toBeNull();
  await db.query('UPDATE categories SET "archivedAt"=NOW() WHERE id=$1', [f.food]); expect(await f.read()).toEqual([]);
  await db.query('UPDATE categories SET "isIncome"=TRUE WHERE id=$1', [f.other]); await f.add(f.other); expect(await f.read()).toEqual([]);
});
it("samples only the 200 newest eligible expenses and never includes income", async () => {
  const f = await fixture(); for (let i = 0; i < 3; i++) await f.add(f.food, "Cafe 7", "2026-10-18");
  await db.query('UPDATE categories SET "isIncome"=TRUE WHERE id=$1', [f.other]); await f.add(f.other, "Cafe 7", "2026-10-19", "INCOME");
  for (let i = 0; i < 200; i++) await f.add(f.food, "Recent shop");
  const rows = await f.read(); expect(rows).toHaveLength(200); expect(rows.every(row => row.merchant === "Recent shop")).toBe(true); expect(suggestCategory("Cafe 7", rows)).toBeNull();
});
