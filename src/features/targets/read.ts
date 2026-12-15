import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { planningWallets, reservationView } from "@/features/planning/repository";
import { seedCategories } from "@/features/finance/read";
import { budgetSpendingSql } from "./sql";
import { budgetView, goalView, contributionView, warningView } from "./repository";
import { budgetProgress, goalFunded, goalProgress, type CategoryBudgetView } from "./domain";

export async function budgetStats(tx: Prisma.TransactionClient, owner: string, budgets: CategoryBudgetView[], today: string) {
  const rows = budgets.length ? await tx.$queryRaw<Array<{ id: string; spent: string }>>(budgetSpendingSql(owner, budgets.map(row => row.id))) : [];
  const spent = new Map(rows.map(row => [row.id, BigInt(row.spent)]));
  return budgets.map(row => ({ ...row, ...budgetProgress(row, spent.get(row.id) ?? 0n, today) }));
}
export async function targetSummary(tx: Prisma.TransactionClient, owner: string, today: string) {
  const budgets = await tx.categoryBudget.findMany({ where: { userId: owner, archivedAt: null, startDate: { lte: new Date(today) }, endDate: { gte: new Date(today) } }, include: { category: true }, take: 100, orderBy: [{ endDate: "asc" }, { id: "asc" }] });
  const stats = await budgetStats(tx, owner, budgets.map(budgetView), today);
  const goals = await tx.savingsGoal.findMany({ where: { userId: owner, archivedAt: null }, include: { reservations: { where: { releasedAt: null, userId: owner } } }, take: 100, orderBy: [{ targetDate: "asc" }, { id: "asc" }] });
  const goalStats = goals.map(row => ({ ...goalView(row), ...goalProgress(goalView(row), goalFunded(row.id, row.reservations.map(reservationView)), today) }));
  return { budgets: stats.map(row => ({ ...row, categoryName: budgets.find(budget => budget.id === row.id)!.category.name })), goals: goalStats };
}
export async function categoryBudgetData(owner: string, today: string, scope: string, page = 1) {
  await seedCategories(owner);
  const archived = scope === "archived", past = scope === "past";
  return getDb().$transaction(async tx => {
    const where: Prisma.CategoryBudgetWhereInput = { userId: owner, archivedAt: archived ? { not: null } : null, ...(!archived ? { endDate: past ? { lt: new Date(today) } : { gte: new Date(today) } } : {}) };
    const rows = await tx.categoryBudget.findMany({ where, include: { category: true }, orderBy: [{ startDate: "desc" }, { id: "asc" }], take: 20, skip: (page - 1) * 20 });
    const stats = await budgetStats(tx, owner, rows.map(budgetView), today);
    const warnings = rows.length ? await tx.budgetWarning.findMany({ where: { userId: owner, dismissedAt: null, OR: rows.map(row => ({ budgetId: row.id, periodStart: row.startDate, periodEnd: row.endDate })) }, take: 100 }) : [];
    const categories = await tx.category.findMany({ where: { userId: owner, isIncome: false }, orderBy: { name: "asc" }, select: { id: true, name: true, archivedAt: true } });
    const preferences = await tx.userPreferences.findUnique({ where: { userId: owner } });
    return { budgets: stats.map(row => ({ ...row, categoryName: rows.find(budget => budget.id === row.id)!.category.name, warnings: preferences?.budgetNotifications === false || !row.notificationsEnabled ? [] : warnings.filter(warning => warning.budgetId === row.id && warning.periodStart.toISOString().slice(0, 10) === row.startDate && warning.periodEnd.toISOString().slice(0, 10) === row.endDate && row.reached.includes(warning.threshold)).map(warningView) })), categories: categories.map(row => ({ ...row, archivedAt: row.archivedAt?.toISOString() ?? null })), total: await tx.categoryBudget.count({ where }), notificationsEnabled: preferences?.budgetNotifications ?? true };
  }, { isolationLevel: "RepeatableRead" });
}
export async function savingsData(owner: string, today: string, archived = false, page = 1) {
  return getDb().$transaction(async tx => {
    const where = { userId: owner, archivedAt: archived ? { not: null } : null };
    const rows = await tx.savingsGoal.findMany({ where, include: { reservations: { where: { userId: owner, releasedAt: null } } }, orderBy: [{ targetDate: "asc" }, { createdAt: "desc" }, { id: "asc" }], take: 20, skip: (page - 1) * 20 });
    return { goals: rows.map(row => ({ ...goalView(row), ...goalProgress(goalView(row), goalFunded(row.id, row.reservations.map(reservationView)), today) })), total: await tx.savingsGoal.count({ where }) };
  }, { isolationLevel: "RepeatableRead" });
}
export async function savingsDetail(owner: string, id: string, today: string, page = 1) {
  return getDb().$transaction(async tx => {
    const row = await tx.savingsGoal.findFirst({ where: { id, userId: owner }, include: { reservations: { where: { userId: owner, releasedAt: null }, include: { wallet: { select: { name: true } } } } } });
    if (!row) return null;
    const goal = goalView(row), reservations = row.reservations.map(reservationView);
    const contributions = await tx.savingsContribution.findMany({ where: { userId: owner, goalId: id }, include: { reservation: { include: { wallet: { select: { name: true } } } } }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 20, skip: (page - 1) * 20 });
    const held = await tx.reservation.groupBy({ by: ["walletId"], where: { userId: owner, releasedAt: null }, _sum: { fundedCentavos: true } });
    const protectedAmounts = new Map(held.map(row => [row.walletId, row._sum.fundedCentavos ?? 0n]));
    const wallets = (await planningWallets(tx, owner)).map(wallet => ({ ...wallet, availableCentavos: (BigInt(wallet.balanceCentavos) - (protectedAmounts.get(wallet.id) ?? 0n)).toString(), allocatedCentavos: row.reservations.filter(row => row.walletId === wallet.id && !row.releasedAt).reduce((sum, row) => sum + row.fundedCentavos, 0n).toString() }));
    return { goal, progress: goalProgress(goal, goalFunded(id, reservations), today), allocations: row.reservations.filter(row => !row.releasedAt).map(row => ({ ...reservationView(row), walletName: row.wallet.name })), wallets, contributions: contributions.map(row => ({ ...contributionView(row), walletName: row.reservation.wallet.name })), total: await tx.savingsContribution.count({ where: { userId: owner, goalId: id } }) };
  }, { isolationLevel: "RepeatableRead" });
}
export type BudgetCardData = Awaited<ReturnType<typeof categoryBudgetData>>["budgets"][number];
export type GoalCardData = Awaited<ReturnType<typeof savingsData>>["goals"][number];
