import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { getDb } from "@/lib/db";
import { persistSetup, emptySetup } from "@/features/onboarding/domain";
import { setupRepository } from "@/features/onboarding/repository";

// Explicitly opt in against a disposable database with both committed migrations applied.
describe.skipIf(process.env.PISO_RUN_DB_TESTS !== "1" || !process.env.DATABASE_URL)("PostgreSQL onboarding integration", () => {
  const ana = randomUUID(); const bea = randomUUID();
  beforeAll(async () => {
    await getDb().user.createMany({ data: [{ id: ana, displayName: "Integration Ana" }, { id: bea, displayName: "Integration Bea" }] });
  });
  afterAll(async () => {
    await getDb().user.deleteMany({ where: { id: { in: [ana, bea] } } });
    await getDb().$disconnect();
  });
  it("persists exact balances, plans and schedules atomically without duplicates", async () => {
    const payload = { ...emptySetup, walletName: "Cash", openingBalance: "1234.56", frequency: "SEMIMONTHLY", nextExpectedDate: "2099-10-25", firstPayday: "10", secondPayday: "25", expectedAmount: "99999", goalName: "Laptop", goalAmount: "50000" };
    await Promise.all([persistSetup(setupRepository, ana, payload, 0, 5, true), persistSetup(setupRepository, ana, payload, 0, 5, true)]);
    const wallets = await getDb().wallet.findMany({ where: { userId: ana } });
    expect(wallets).toHaveLength(1); expect(wallets[0].openingBalanceCentavos).toBe(123456n);
    const user = await getDb().user.findUniqueOrThrow({ where: { id: ana }, include: { incomeSchedule: true, setupPlan: true, onboarding: true } });
    expect(user.onboardedAt).not.toBeNull(); expect(user.incomeSchedule?.recurrenceDays).toEqual([10, 25]); expect(user.setupPlan?.savingsGoalTargetCentavos).toBe(5000000n); expect(user.onboarding?.completed).toBe(true);
  });
  it("cannot write the other account via submitted IDs", async () => {
    await persistSetup(setupRepository, bea, { ...emptySetup, walletName: "Bea wallet", userId: ana }, 0, 5, true);
    expect(await getDb().wallet.count({ where: { userId: ana, name: "Bea wallet" } })).toBe(0);
    expect(await getDb().wallet.count({ where: { userId: bea, name: "Bea wallet" } })).toBe(1);
  });
  it("database RLS is enabled with no browser access policies on app-owned tables", async () => {
    const tables = ["users", "user_preferences", "wallets", "categories", "onboarding_drafts", "income_schedules", "setup_plans", "recovery_grants", "auth_throttles"];
    const rows = await getDb().$queryRaw<Array<{ tablename: string; rowsecurity: boolean }>>`SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public'`;
    for (const table of tables) expect(rows.find(row => row.tablename === table)?.rowsecurity).toBe(true);
    const policies = await getDb().$queryRaw<Array<{ tablename: string }>>`SELECT tablename FROM pg_policies WHERE schemaname = 'public'`;
    expect(policies.filter(policy => tables.includes(policy.tablename))).toHaveLength(0);
  });
});
