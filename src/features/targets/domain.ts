import { FinanceError, validDate } from "../finance/domain.ts";
import type { ReservationView } from "../planning/domain.ts";

export const thresholdOptions = [50, 75, 90, 100, 101]; // 101 is the strictly-exceeded event, not 101% usage.
export type PeriodKind = "WEEKLY" | "MONTHLY" | "CUSTOM";
export type CategoryBudgetView = { id: string; userId: string; categoryId: string; name: string; frequency: PeriodKind; startDate: string; endDate: string; limitCentavos: string; thresholds: number[]; notificationsEnabled: boolean; archivedAt: string | null; version: number };
export type GoalView = { id: string; userId: string; name: string; targetCentavos: string; targetDate: string | null; cadence: "WEEKLY" | "MONTHLY"; completedAt: string | null; archivedAt: string | null; version: number };
export type ContributionView = { id: string; userId: string; goalId: string; reservationId: string; direction: "ALLOCATE" | "WITHDRAW"; amountCentavos: string; createdAt: string };
export type WarningView = { id: string; userId: string; budgetId: string; periodStart: string; periodEnd: string; threshold: number; dismissedAt: string | null };
export function addDays(day: string, days: number) {
  if (!validDate(day)) throw new FinanceError("Choose a valid date.");
  const date = new Date(`${day}T00:00:00Z`); date.setUTCDate(date.getUTCDate() + days); return date.toISOString().slice(0, 10);
}
export function budgetPeriod(frequency: string, start: string, end = "") {
  if (!validDate(start)) throw new FinanceError("Choose a valid start date.");
  if (frequency === "MONTHLY") { const first = `${start.slice(0, 7)}-01`; const date = new Date(`${first}T00:00:00Z`); date.setUTCMonth(date.getUTCMonth() + 1); date.setUTCDate(0); return { startDate: first, endDate: date.toISOString().slice(0, 10) }; }
  if (frequency === "WEEKLY") return { startDate: start, endDate: addDays(start, 6) };
  if (frequency !== "CUSTOM" || !validDate(end) || end < start || (new Date(end).getTime() - new Date(start).getTime()) / 86400000 > 365) throw new FinanceError("Choose a custom period of 1 to 366 calendar days.");
  return { startDate: start, endDate: end };
}
export function nextBudgetPeriod(budget: CategoryBudgetView) {
  const start = addDays(budget.endDate, 1);
  const span = (new Date(budget.endDate).getTime() - new Date(budget.startDate).getTime()) / 86400000;
  return budgetPeriod(budget.frequency, start, addDays(start, span));
}
export function percentUsed(amount: bigint, target: bigint) { return Number((amount * 10000n / target) > 1_000_000n ? 1_000_000n : amount * 10000n / target) / 100; }
export function reachedThresholds(spent: bigint, limit: bigint, thresholds: number[]) { return thresholds.filter(threshold => threshold === 101 ? spent > limit : spent * 100n >= limit * BigInt(threshold)); }
export function budgetProgress(budget: CategoryBudgetView, spent: bigint, today: string) {
  const limit = BigInt(budget.limitCentavos);
  return { spentCentavos: spent.toString(), remainingCentavos: (limit - spent).toString(), percent: percentUsed(spent, limit), reached: reachedThresholds(spent, limit, budget.thresholds), status: budget.archivedAt ? "ARCHIVED" : today < budget.startDate ? "UPCOMING" : today > budget.endDate ? "ENDED" : spent > limit ? "EXCEEDED" : spent === limit ? "REACHED" : spent * 100n >= limit * 90n ? "NEAR_LIMIT" : "ON_TRACK" };
}
export function goalFunded(goalId: string, reservations: ReservationView[]) { return reservations.filter(row => row.goalId === goalId && !row.releasedAt).reduce((sum, row) => sum + BigInt(row.fundedCentavos), 0n); }
export function goalProgress(goal: GoalView, funded: bigint, today: string) {
  const target = BigInt(goal.targetCentavos), remaining = target > funded ? target - funded : 0n;
  let periods = 0;
  if (goal.targetDate && goal.targetDate >= today && remaining > 0n && !goal.completedAt && !goal.archivedAt) {
    if (goal.cadence === "WEEKLY") periods = Math.floor((new Date(goal.targetDate).getTime() - new Date(today).getTime()) / 604800000) + 1;
    else {
      // One contribution today, then the same calendar day monthly, clamped to each month's last day.
      const anchor = new Date(`${today}T00:00:00Z`);
      for (let month = 0; month < 1200; month++) {
        const last = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + month + 1, 0));
        const date = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + month, Math.min(anchor.getUTCDate(), last.getUTCDate()))).toISOString().slice(0, 10);
        if (date > goal.targetDate) break; periods++;
      }
    }
  }
  const nextMilestone = [25, 50, 75, 100].find(value => funded * 100n < target * BigInt(value)) ?? null;
  return { fundedCentavos: funded.toString(), remainingCentavos: remaining.toString(), percent: percentUsed(funded, target), periods, suggestedCentavos: periods ? ((remaining + BigInt(periods) - 1n) / BigInt(periods)).toString() : null, nextMilestone, status: goal.archivedAt ? "ARCHIVED" : goal.completedAt ? "COMPLETED" : remaining === 0n ? "READY" : goal.targetDate && goal.targetDate < today ? "OVERDUE" : "SAVING" };
}
