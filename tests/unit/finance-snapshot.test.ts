import { beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ transaction: vi.fn(), seed: vi.fn(), raw: vi.fn(), wallets: vi.fn(), categories: vi.fn(), entries: vi.fn(), totals: vi.fn(), income: vi.fn(), plan: vi.fn(), cycle: vi.fn(), reservations: vi.fn() }));
vi.mock("@/lib/db", () => ({ getDb: () => ({ $transaction: mocks.transaction, category: { createMany: mocks.seed } }) }));
import { dashboardData } from "@/features/finance/read";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.transaction.mockImplementation(work => work({ $queryRaw: mocks.raw, wallet: { findMany: mocks.wallets }, category: { findMany: mocks.categories }, financialTransaction: { findMany: mocks.entries, groupBy: mocks.totals }, incomeSchedule: { findUnique: mocks.income }, setupPlan: { findUnique: mocks.plan }, budgetCycle: { findFirst: mocks.cycle }, reservation: { findMany: mocks.reservations }, categoryBudget: { findMany: async () => [] }, savingsGoal: { findMany: async () => [] } }));
  for (const fn of [mocks.raw, mocks.wallets, mocks.categories, mocks.entries]) fn.mockResolvedValue([]);
  mocks.totals.mockResolvedValue([{ type: "INCOME", _sum: { amountCentavos: 150000n } }, { type: "EXPENSE", _sum: { amountCentavos: 14529n } }]);
  mocks.income.mockResolvedValue(null); mocks.plan.mockResolvedValue(null);
  mocks.cycle.mockResolvedValue(null); mocks.reservations.mockResolvedValue([]);
});
it("reads dashboard balances, recent activity and cash flow from one owned database snapshot", async () => {
  const result = await dashboardData("owner", "2026-10-15", true);
  expect(mocks.transaction).toHaveBeenCalledTimes(1); expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "RepeatableRead" });
  expect(mocks.entries).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "owner", deletedAt: null }, take: 5 }));
  expect(mocks.totals).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ userId: "owner", type: { in: ["INCOME", "EXPENSE"] } }) }));
  expect(result.totals).toEqual({ income: 150000n, expenses: 14529n, net: 135471n }); expect(result.options.hideBalances).toBe(true);
  expect(mocks.cycle).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "owner", closedAt: null } }));
  expect(mocks.reservations).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "owner", releasedAt: null } }));
});
it("uses the same wallet snapshot for the dashboard guide and balance cards", async () => {
  mocks.raw.mockResolvedValue([{ id: "cash", balance: 100000n }]);
  mocks.wallets.mockResolvedValue([{ id: "cash", userId: "owner", name: "Cash", openingBalanceCentavos: 100000n, includeInSpendable: true, archivedAt: null }]);
  mocks.cycle.mockResolvedValue({ id: "cycle", userId: "owner", name: "Payday", startDate: new Date("2026-10-15"), endDate: new Date("2026-10-17"), closedAt: null, closingSnapshot: null, version: 0, wallets: [{ walletId: "cash" }] });
  mocks.reservations.mockResolvedValue([{ id: "rent", userId: "owner", walletId: "cash", name: "Rent", amountCentavos: 80000n, fundedCentavos: 60000n, dueDate: null, releasedAt: null, version: 0 }]);
  const result = await dashboardData("owner", "2026-10-15");
  expect(mocks.transaction).toHaveBeenCalledTimes(1); expect(mocks.raw).toHaveBeenCalledTimes(1);
  expect(result.planning.guide).toMatchObject({ eligibleCentavos: "100000", reservedCentavos: "60000", availableCentavos: "40000", dailyCentavos: "13333" });
});
