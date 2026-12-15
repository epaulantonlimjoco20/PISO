// @vitest-environment node
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, it, expect } from "vitest";
import { budgetSpendingSql } from "@/features/targets/sql";
import { balanceSql, reservationCoverageSql } from "@/features/finance/sql";
const db = new PGlite();
const owner = randomUUID(), foreign = randomUUID(), cash = randomUUID(), food = randomUUID(), salary = randomUUID(), other = randomUUID(), budget = randomUUID(), goal = randomUUID(), reservation = randomUUID(), expense = randomUUID();
const existingReservation = randomUUID();
beforeAll(async()=>{
  for (const name of ["20261015000100_foundation","20261015000200_auth_onboarding","20261015000300_financial_engine","20261017000100_budget_intelligence"]) await db.exec(readFileSync(`prisma/migrations/${name}/migration.sql`,"utf8"));
  await db.query('INSERT INTO users(id,"displayName","updatedAt") VALUES($1,\'Ana\',NOW()),($2,\'Bea\',NOW())',[owner,foreign]);
  await db.query('INSERT INTO wallets(id,"userId",name,type,"openingBalanceCentavos","updatedAt") VALUES($1,$2,\'Cash\',\'CASH\',500000,NOW())',[cash,owner]);
  await db.query('INSERT INTO categories(id,"userId",name,"isIncome") VALUES($1,$4,\'Food\',false),($2,$4,\'Salary\',true),($3,$4,\'Travel\',false)',[food,salary,other,owner]);
  await db.query('INSERT INTO financial_transactions(id,"userId","walletId","categoryId",type,"amountCentavos","occurredAt","updatedAt") VALUES($1,$2,$3,$4,\'EXPENSE\',125000,\'2026-10-18\',NOW())',[expense,owner,cash,food]);
  await db.query('INSERT INTO reservations(id,"userId","walletId",name,"amountCentavos","fundedCentavos","updatedAt") VALUES($1,$2,$3,\'Existing rent\',5000,5000,NOW())',[existingReservation,owner,cash]);
  await db.exec(readFileSync("prisma/migrations/20261017000200_budgets_and_savings/migration.sql","utf8"));
  await db.query('INSERT INTO category_budgets(id,"userId","categoryId",name,frequency,"startDate","endDate","limitCentavos","updatedAt") VALUES($1,$2,$3,\'Food\',\'MONTHLY\',\'2026-10-01\',\'2026-10-31\',300000,NOW())',[budget,owner,food]);
  await db.query('INSERT INTO savings_goals(id,"userId",name,"targetCentavos","updatedAt") VALUES($1,$2,\'Laptop\',100000,NOW())',[goal,owner]);
},30000);
afterAll(async()=>{await db.close();});
const spending=async(user=owner)=>{const sql=budgetSpendingSql(user,[budget]);return(await db.query<{id:string;spent:string}>(sql.text,sql.values)).rows;};
it("applies the fifth migration without rewriting existing financial records",async()=>{expect(await spending()).toEqual([{id:budget,spent:"125000"}]); const sql=balanceSql(owner,cash);expect(String((await db.query<{balance:string}>(sql.text,sql.values)).rows[0].balance)).toBe("375000");expect((await db.query<{goalId:string|null;fundedCentavos:string}>('SELECT "goalId","fundedCentavos"::text FROM reservations WHERE id=$1',[existingReservation])).rows).toEqual([{goalId:null,fundedCentavos:"5000"}]);});
it("production spending SQL excludes income, refunds, transfers and reconciliation",async()=>{
  await db.query('INSERT INTO financial_transactions(id,"userId","walletId","categoryId",type,"amountCentavos","occurredAt","updatedAt") VALUES($1,$2,$3,$4,\'INCOME\',10000,\'2026-10-18\',NOW())',[randomUUID(),owner,cash,salary]);
  await db.query('INSERT INTO financial_transactions(id,"userId","walletId",type,"amountCentavos","occurredAt","previousBalanceCentavos","targetBalanceCentavos","updatedAt") VALUES($1,$2,$3,\'ADJUSTMENT\',-1000,\'2026-10-18\',385000,384000,NOW())',[randomUUID(),owner,cash]);
  const bank = randomUUID(); await db.query('INSERT INTO wallets(id,"userId",name,type,"openingBalanceCentavos","updatedAt") VALUES($1,$2,\'Bank\',\'BANK\',0,NOW())',[bank,owner]);
  await db.query('INSERT INTO financial_transactions(id,"userId","walletId","destinationWalletId",type,"amountCentavos","occurredAt","updatedAt") VALUES($1,$2,$3,$4,\'TRANSFER\',20000,\'2026-10-18\',NOW())',[randomUUID(),owner,cash,bank]);
  expect((await spending())[0].spent).toBe("125000");expect(await spending(foreign)).toEqual([]);
});
it("reflects edits, deletion and category reassignment immediately",async()=>{
  await db.query('UPDATE financial_transactions SET "amountCentavos"=200000 WHERE id=$1',[expense]);expect((await spending())[0].spent).toBe("200000");
  await db.query('UPDATE financial_transactions SET "categoryId"=$2 WHERE id=$1',[expense,other]);expect((await spending())[0].spent).toBe("0");
  await db.query('UPDATE financial_transactions SET "categoryId"=$2,"deletedAt"=NOW() WHERE id=$1',[expense,food]);expect((await spending())[0].spent).toBe("0");
  await db.query('UPDATE financial_transactions SET "amountCentavos"=125000,"deletedAt"=NULL WHERE id=$1',[expense]);
});
it("deduplicates threshold receipts for a budget period and enforces ownership",async()=>{
  const insert='INSERT INTO budget_warnings(id,"userId","budgetId","periodStart","periodEnd",threshold) VALUES($1,$2,$3,\'2026-10-01\',\'2026-10-31\',50)';
  await db.query(insert,[randomUUID(),owner,budget]);await expect(db.query(insert,[randomUUID(),owner,budget])).rejects.toThrow(/unique/i);
  await expect(db.query(insert,[randomUUID(),foreign,budget])).rejects.toThrow();
  await expect(db.query('UPDATE category_budgets SET thresholds=ARRAY[42] WHERE id=$1',[budget])).rejects.toThrow(/check/i);
});
it("savings reservations affect protection once and never create tracked funds",async()=>{
  const balance=balanceSql(owner,cash);const before=String((await db.query<{balance:string}>(balance.text,balance.values)).rows[0].balance);
  await db.query('INSERT INTO reservations(id,"userId","walletId","goalId",name,"amountCentavos","fundedCentavos","updatedAt") VALUES($1,$2,$3,$4,\'Laptop\',60000,60000,NOW())',[reservation,owner,cash,goal]);
  await db.query('INSERT INTO savings_contributions(id,"userId","goalId","reservationId",direction,"amountCentavos") VALUES($1,$2,$3,$4,\'ALLOCATE\',60000)',[randomUUID(),owner,goal,reservation]);
  expect(String((await db.query<{balance:string}>(balance.text,balance.values)).rows[0].balance)).toBe(before);
  const coverage=reservationCoverageSql(owner,[cash]);expect((await db.query(coverage.text,coverage.values)).rows).toHaveLength(0);
  await expect(db.query('INSERT INTO reservations(id,"userId","walletId","goalId",name,"amountCentavos","fundedCentavos","updatedAt") VALUES($1,$2,$3,$4,\'Duplicate\',100,100,NOW())',[randomUUID(),owner,cash,goal])).rejects.toThrow(/unique/i);
});
it("rejects foreign and mismatched goal-reservation contribution references",async()=>{
  await expect(db.query('UPDATE savings_goals SET "userId"=$2 WHERE id=$1',[goal,foreign])).rejects.toThrow(/foreign key/i);
  await expect(db.query('INSERT INTO savings_contributions(id,"userId","goalId","reservationId",direction,"amountCentavos") VALUES($1,$2,$3,$4,\'ALLOCATE\',100)',[randomUUID(),foreign,goal,reservation])).rejects.toThrow(/foreign key/i);
  await expect(db.query('UPDATE savings_contributions SET "amountCentavos"=0')).rejects.toThrow(/check/i);
});
it("denies browser-role access to category budgets, warnings, goals and contribution events",async()=>{
  await db.exec('CREATE ROLE targets_browser NOLOGIN; GRANT USAGE ON SCHEMA public TO targets_browser; GRANT SELECT,INSERT ON ALL TABLES IN SCHEMA public TO targets_browser; SET ROLE targets_browser;');
  try {for(const table of ["category_budgets","budget_warnings","savings_goals","savings_contributions"]) expect((await db.query(`SELECT * FROM ${table}`)).rows).toHaveLength(0);
    await expect(db.query('INSERT INTO savings_goals(id,"userId",name,"targetCentavos","updatedAt") VALUES($1,$2,\'Denied\',100,NOW())',[randomUUID(),owner])).rejects.toThrow(/row-level security/i);
  }finally{await db.exec("RESET ROLE;");}
});
