// @vitest-environment node
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { balanceSql, reservationCoverageSql } from "@/features/finance/sql";

const db = new PGlite();
const owner = randomUUID(), foreign = randomUUID(), cash = randomUUID(), cycle = randomUUID();
beforeAll(async () => {
  for (const name of ["20261015000100_foundation", "20261015000200_auth_onboarding", "20261015000300_financial_engine"]) await db.exec(readFileSync(`prisma/migrations/${name}/migration.sql`, "utf8"));
  await db.query('INSERT INTO users (id,"displayName","updatedAt") VALUES ($1,\'Planning fixture\',NOW()),($2,\'Foreign fixture\',NOW())', [owner, foreign]);
  await db.query('INSERT INTO wallets (id,"userId",name,type,"openingBalanceCentavos","updatedAt") VALUES ($1,$2,\'Existing cash\',\'CASH\',100000,NOW())', [cash, owner]);
  await db.exec(readFileSync("prisma/migrations/20261017000100_budget_intelligence/migration.sql", "utf8"));
  await db.query('INSERT INTO budget_cycles (id,"userId",name,"startDate","endDate","updatedAt") VALUES ($1,$2,\'Payday\',\'2026-10-17\',\'2026-10-19\',NOW())', [cycle, owner]);
  await db.query('INSERT INTO budget_cycle_wallets ("cycleId","walletId","userId") VALUES ($1,$2,$3)', [cycle, cash, owner]);
}, 30000);
afterAll(async () => { await db.close(); });
const reserve = async (funding: string, user = owner, wallet = cash) => {
  const id = randomUUID(); await db.query('INSERT INTO reservations (id,"userId","walletId",name,"amountCentavos","fundedCentavos","updatedAt") VALUES ($1,$2,$3,\'Rent\',80000,$4,NOW())', [id, user, wallet, funding]); return id;
};
it("adds planning tables without changing existing wallet money", async () => {
  const query = balanceSql(owner, cash); expect(String((await db.query<{ balance: string }>(query.text, query.values)).rows[0].balance)).toBe("100000");
});
it("enforces one open cycle per owner and ordered, bounded periods", async () => {
  await expect(db.query('INSERT INTO budget_cycles (id,"userId",name,"startDate","endDate","updatedAt") VALUES ($1,$2,\'Duplicate\',\'2026-10-17\',\'2026-10-19\',NOW())', [randomUUID(), owner])).rejects.toThrow(/unique/i);
  await expect(db.query('INSERT INTO budget_cycles (id,"userId",name,"startDate","endDate","updatedAt") VALUES ($1,$2,\'Reversed\',\'2026-10-19\',\'2026-10-17\',NOW())', [randomUUID(), foreign])).rejects.toThrow(/check/i);
  await expect(db.query('UPDATE budget_cycles SET "closedAt"=NOW() WHERE id=$1', [cycle])).rejects.toThrow(/check/i);
});
it("enforces composite wallet and cycle ownership in SQL", async () => {
  await expect(reserve("100", foreign)).rejects.toThrow(/foreign key/i);
  await expect(db.query('UPDATE budget_cycle_wallets SET "userId"=$3 WHERE "cycleId"=$1 AND "walletId"=$2', [cycle, cash, foreign])).rejects.toThrow(/foreign key/i);
});
it("rejects negative or excessive reservation funding at the database boundary", async () => {
  await expect(reserve("-1")).rejects.toThrow(/check/i);
  await expect(reserve("80001")).rejects.toThrow(/check/i);
});
it("production coverage SQL detects overlapping funding and excludes releases without moving money", async () => {
  const first = await reserve("60000"); const query = reservationCoverageSql(owner, [cash]);
  expect((await db.query(query.text, query.values)).rows).toHaveLength(0);
  const second = await reserve("60000"); // Deliberately bypass the application lock to exercise the defensive query.
  expect((await db.query(query.text, query.values)).rows).toEqual([{ id: cash }]);
  await db.query('UPDATE reservations SET "releasedAt"=NOW() WHERE id=$1', [second]);
  expect((await db.query(query.text, query.values)).rows).toHaveLength(0);
  const balance = balanceSql(owner, cash); expect(String((await db.query<{ balance: string }>(balance.text, balance.values)).rows[0].balance)).toBe("100000");
  await db.query('UPDATE reservations SET "releasedAt"=NOW() WHERE id=$1', [first]);
});
it("denies browser-role reads and writes to every planning table under RLS", async () => {
  await db.exec('CREATE ROLE planning_browser NOLOGIN; GRANT USAGE ON SCHEMA public TO planning_browser; GRANT SELECT,INSERT ON ALL TABLES IN SCHEMA public TO planning_browser; SET ROLE planning_browser;');
  try {
    for (const table of ["budget_cycles", "budget_cycle_wallets", "reservations"]) expect((await db.query(`SELECT * FROM ${table}`)).rows).toHaveLength(0);
    await expect(db.query('INSERT INTO budget_cycle_wallets ("cycleId","walletId","userId") VALUES ($1,$2,$3)', [cycle, cash, owner])).rejects.toThrow(/row-level security/i);
  } finally { await db.exec("RESET ROLE;"); }
});
