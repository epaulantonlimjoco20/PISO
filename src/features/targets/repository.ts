import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { withOwnerLock } from "@/features/finance/repository";
import { planningTransaction, dateOnly, reservationView } from "@/features/planning/repository";
import type { CategoryBudgetView, GoalView, ContributionView, WarningView } from "./domain";
import type { TargetRepository } from "./engine";
import { syncBudgetWarnings } from "./warnings";

export function budgetView(row: Prisma.CategoryBudgetGetPayload<object>): CategoryBudgetView { return { ...row, frequency: row.frequency as CategoryBudgetView["frequency"], limitCentavos: row.limitCentavos.toString(), startDate: dateOnly(row.startDate), endDate: dateOnly(row.endDate), archivedAt: row.archivedAt?.toISOString() ?? null }; }
export function goalView(row: Prisma.SavingsGoalGetPayload<object>): GoalView { return { ...row, targetCentavos: row.targetCentavos.toString(), targetDate: row.targetDate ? dateOnly(row.targetDate) : null, cadence: row.cadence as GoalView["cadence"], completedAt: row.completedAt?.toISOString() ?? null, archivedAt: row.archivedAt?.toISOString() ?? null }; }
export function contributionView(row: Prisma.SavingsContributionGetPayload<object>): ContributionView { return { ...row, direction: row.direction as ContributionView["direction"], amountCentavos: row.amountCentavos.toString(), createdAt: row.createdAt.toISOString() }; }
export function warningView(row: Prisma.BudgetWarningGetPayload<object>): WarningView { return { ...row, periodStart: dateOnly(row.periodStart), periodEnd: dateOnly(row.periodEnd), dismissedAt: row.dismissedAt?.toISOString() ?? null }; }
const date = (value: string) => new Date(`${value}T00:00:00Z`);
export const targetRepository: TargetRepository = {
  transaction: (owner, work) => withOwnerLock(owner, tx => work({
    ...planningTransaction(tx, owner),
    async budgets() { return (await tx.categoryBudget.findMany({ where: { userId: owner, archivedAt: null } })).map(budgetView); },
    async budget(id) { const row = await tx.categoryBudget.findFirst({ where: { id, userId: owner } }); return row ? budgetView(row) : null; },
    async saveBudget(row, create) {
      const data = { categoryId: row.categoryId, name: row.name, frequency: row.frequency, startDate: date(row.startDate), endDate: date(row.endDate), limitCentavos: BigInt(row.limitCentavos), thresholds: row.thresholds, notificationsEnabled: row.notificationsEnabled, archivedAt: row.archivedAt ? new Date(row.archivedAt) : null, version: row.version };
      if (create) await tx.categoryBudget.create({ data: { id: row.id, userId: owner, ...data } }); else await tx.categoryBudget.updateMany({ where: { id: row.id, userId: owner }, data });
    },
    async goals() { return (await tx.savingsGoal.findMany({ where: { userId: owner, archivedAt: null } })).map(goalView); },
    async goal(id) { const row = await tx.savingsGoal.findFirst({ where: { id, userId: owner } }); return row ? goalView(row) : null; },
    async saveGoal(row, create) {
      const data = { name: row.name, targetCentavos: BigInt(row.targetCentavos), targetDate: row.targetDate ? date(row.targetDate) : null, cadence: row.cadence, completedAt: row.completedAt ? new Date(row.completedAt) : null, archivedAt: row.archivedAt ? new Date(row.archivedAt) : null, version: row.version };
      if (create) await tx.savingsGoal.create({ data: { id: row.id, userId: owner, ...data } }); else await tx.savingsGoal.updateMany({ where: { id: row.id, userId: owner }, data });
    },
    async goalReservations(goalId) { return (await tx.reservation.findMany({ where: { userId: owner, goalId } })).map(reservationView); },
    async saveContribution(row) { await tx.savingsContribution.create({ data: { ...row, userId: owner, amountCentavos: BigInt(row.amountCentavos), createdAt: new Date(row.createdAt) } }); },
    async warning(id) { const row = await tx.budgetWarning.findFirst({ where: { id, userId: owner } }); return row ? warningView(row) : null; },
    async dismissWarning(id) { await tx.budgetWarning.updateMany({ where: { id, userId: owner, dismissedAt: null }, data: { dismissedAt: new Date() } }); },
    syncWarnings: () => syncBudgetWarnings(tx, owner),
  })),
};
