import { createHash, randomUUID } from "node:crypto";
import { FinanceError, uuidPattern, validDate, type MutationResult } from "../finance/domain.ts";
import { validateMoneyAmount } from "../../lib/money/index.ts";
import type { PlanningTransaction } from "../planning/engine.ts";
import { budgetPeriod, nextBudgetPeriod, goalFunded, thresholdOptions, type CategoryBudgetView, type GoalView, type ContributionView, type WarningView } from "./domain.ts";

export type TargetTransaction = PlanningTransaction & {
  budgets(): Promise<CategoryBudgetView[]>;
  budget(id: string): Promise<CategoryBudgetView | null>;
  saveBudget(row: CategoryBudgetView, create: boolean): Promise<void>;
  goals(): Promise<GoalView[]>;
  goal(id: string): Promise<GoalView | null>;
  saveGoal(row: GoalView, create: boolean): Promise<void>;
  goalReservations(goalId: string): Promise<import("../planning/domain.ts").ReservationView[]>;
  saveContribution(row: ContributionView): Promise<void>;
  warning(id: string): Promise<WarningView | null>;
  dismissWarning(id: string): Promise<void>;
  syncWarnings(): Promise<void>;
};
export type TargetRepository = { transaction<T>(owner: string, work: (tx: TargetTransaction) => Promise<T>): Promise<T> };
const text = (input: Record<string, unknown>, key: string, max = 80, optional = false) => {
  const value = input[key] ?? "";
  if (typeof value !== "string" || value.trim().length > max || (!optional && !value.trim())) throw new FinanceError(`Check ${key}.`, 400, { [key]: `Enter ${optional ? "up to" : "1 to"} ${max} characters.` });
  return value.trim();
};
const id = (input: Record<string, unknown>, key = "id") => { const value = input[key]; if (typeof value !== "string" || !uuidPattern.test(value)) throw new FinanceError("Choose a valid record."); return value; };
const amount = (input: Record<string, unknown>, key: string) => { try { return validateMoneyAmount(input[key]).toString(); } catch { throw new FinanceError("Check the amount.", 400, { [key]: "Enter a positive peso amount, up to two decimals and no commas." }); } };
const version = (input: Record<string, unknown>, current: number) => { if (input.version !== current) throw new FinanceError("This record changed. Refresh before trying again.", 409); };

export async function executeTargets(repository: TargetRepository, owner: string | null, input: Record<string, unknown>, today: string): Promise<MutationResult> {
  if (!owner) throw new FinanceError("Please log in again.", 401);
  if (!validDate(today)) throw new FinanceError("The account calendar date is unavailable. Please refresh.");
  const key = id(input, "key"), action = text(input, "action", 40);
  const hash = createHash("sha256").update(JSON.stringify(Object.fromEntries(Object.keys(input).filter(key => key !== "key" && key !== "userId").sort().map(key => [key, input[key]])))).digest("hex");
  return repository.transaction(owner, async tx => {
    const replay = await tx.operation(key);
    if (replay) { if (replay.requestHash !== hash) throw new FinanceError("That submission key was already used with different details.", 409); return replay.result; }
    const now = new Date().toISOString(); let resultId = "";
    if (action.startsWith("budget.")) {
      if (!["budget.create", "budget.update", "budget.archive", "budget.restore", "budget.renew"].includes(action)) throw new FinanceError("Unknown budget operation.");
      const current = action === "budget.create" ? null : await tx.budget(id(input));
      if (action !== "budget.create" && !current) throw new FinanceError("Budget not found.", 404);
      if (current) version(input, current.version);
      const create = action === "budget.create" || action === "budget.renew";
      let next: CategoryBudgetView;
      if (action === "budget.archive" || action === "budget.restore") next = { ...current!, archivedAt: action === "budget.archive" ? now : null, version: current!.version + 1 };
      else if (action === "budget.renew") next = { ...current!, id: randomUUID(), ...nextBudgetPeriod(current!), archivedAt: null, version: 0 };
      else {
        if (current?.archivedAt) throw new FinanceError("Restore the budget before editing it.");
        const categoryId = id(input, "categoryId"), category = await tx.category(categoryId);
        if (!category || category.isIncome || (category.archivedAt && categoryId !== current?.categoryId)) throw new FinanceError("Choose one of your active expense categories.");
        const frequency = text(input, "frequency", 10);
        const period = budgetPeriod(frequency, text(input, "startDate", 10), text(input, "endDate", 10, true));
        if (!validDate(period.endDate)) throw new FinanceError("Choose a supported calendar period.");
        if (!Array.isArray(input.thresholds) || input.thresholds.some(value => !thresholdOptions.includes(value as number)) || new Set(input.thresholds).size !== input.thresholds.length || typeof input.notificationsEnabled !== "boolean") throw new FinanceError("Choose supported warning thresholds and preferences.");
        next = { id: current?.id ?? randomUUID(), userId: owner, categoryId, name: text(input, "name"), frequency: frequency as CategoryBudgetView["frequency"], ...period, limitCentavos: amount(input, "limit"), thresholds: input.thresholds as number[], notificationsEnabled: input.notificationsEnabled, archivedAt: null, version: current ? current.version + 1 : 0 };
      }
      if (!next.archivedAt) {
        const budgets = await tx.budgets();
        if ((create || current?.archivedAt) && budgets.length >= 100) throw new FinanceError("Archive an old budget before adding another. Up to 100 unarchived periods are supported.");
        if (budgets.some(row => row.id !== next.id && row.categoryId === next.categoryId && row.startDate <= next.endDate && row.endDate >= next.startDate)) throw new FinanceError("This category already has a budget overlapping those dates. Edit it or choose another period.", 409);
      }
      await tx.saveBudget(next, create); await tx.audit(next.id, action, create ? null : current, next); await tx.syncWarnings(); resultId = next.id;
    } else if (action.startsWith("goal.")) {
      if (!["goal.create", "goal.update", "goal.complete", "goal.archive", "goal.restore", "goal.allocate", "goal.withdraw"].includes(action)) throw new FinanceError("Unknown goal operation.");
      const create = action === "goal.create", current = create ? null : await tx.goal(id(input));
      if (!create && !current) throw new FinanceError("Savings goal not found.", 404);
      if (current) version(input, current.version);
      const rows = current ? await tx.goalReservations(current.id) : [];
      const funded = current ? goalFunded(current.id, rows) : 0n;
      let next: GoalView;
      if (["goal.allocate", "goal.withdraw"].includes(action)) {
        if (current!.archivedAt || (action === "goal.allocate" && current!.completedAt)) throw new FinanceError("Restore or reopen the goal before adding funding.");
        const walletId = id(input, "walletId"), wallet = await tx.wallet(walletId);
        if (!wallet || wallet.archivedAt) throw new FinanceError("Choose one of your active wallets.");
        const cents = BigInt(amount(input, "amount"));
        const previous = rows.find(row => row.walletId === walletId) ?? null;
        const previousFunded = previous && !previous.releasedAt ? BigInt(previous.fundedCentavos) : 0n;
        if (action === "goal.allocate") {
          if (funded + cents > BigInt(current!.targetCentavos)) throw new FinanceError("This allocation exceeds the remaining goal target.");
          if (cents > await tx.balance(walletId) - await tx.reserved(walletId)) throw new FinanceError("This wallet does not have enough unreserved funds.");
          if ((!previous || previous.releasedAt) && (await tx.reservations()).length >= 200) throw new FinanceError("Release an old reservation first. Up to 200 active allocations/reservations are supported.");
        } else if (cents > previousFunded) throw new FinanceError("Withdraw no more than this wallet's allocation to the goal.");
        const after = previousFunded + (action === "goal.allocate" ? cents : -cents);
        const reservation = { id: previous?.id ?? randomUUID(), userId: owner, walletId, goalId: current!.id, name: current!.name, amountCentavos: after > 0n ? after.toString() : previous!.amountCentavos, fundedCentavos: after > 0n ? after.toString() : previous!.fundedCentavos, dueDate: current!.targetDate, note: "Savings allocation; manage through the goal.", releasedAt: after === 0n ? now : null, version: previous ? previous.version + 1 : 0 };
        await tx.saveReservation(reservation, !previous); await tx.audit(reservation.id, action, previous, reservation);
        const contribution: ContributionView = { id: randomUUID(), userId: owner, goalId: current!.id, reservationId: reservation.id, direction: action === "goal.allocate" ? "ALLOCATE" : "WITHDRAW", amountCentavos: cents.toString(), createdAt: now };
        await tx.saveContribution(contribution);
        next = { ...current!, completedAt: action === "goal.withdraw" ? null : current!.completedAt, version: current!.version + 1 };
      } else if (action === "goal.archive" || action === "goal.restore") {
        if (action === "goal.archive" && funded > 0n) throw new FinanceError("Withdraw the goal's allocations before archiving. Archiving cannot silently release protected funds.");
        next = { ...current!, archivedAt: action === "goal.archive" ? now : null, version: current!.version + 1 };
      } else if (action === "goal.complete") {
        if (current!.archivedAt || current!.completedAt || funded < BigInt(current!.targetCentavos)) throw new FinanceError("Fund the full target before marking this goal completed.");
        next = { ...current!, completedAt: now, version: current!.version + 1 };
      } else {
        if (current?.archivedAt) throw new FinanceError("Restore the goal before editing it.");
        const targetDate = text(input, "targetDate", 10, true) || null, cadence = text(input, "cadence", 10);
        if ((targetDate && !validDate(targetDate)) || !["WEEKLY", "MONTHLY"].includes(cadence)) throw new FinanceError("Choose a valid target date and contribution frequency.");
        const targetCentavos = amount(input, "target");
        next = { id: current?.id ?? randomUUID(), userId: owner, name: text(input, "name"), targetCentavos, targetDate, cadence: cadence as GoalView["cadence"], completedAt: current?.completedAt && funded >= BigInt(targetCentavos) ? current.completedAt : null, archivedAt: null, version: current ? current.version + 1 : 0 };
      }
      if ((create || (action === "goal.restore" && current?.archivedAt)) && (await tx.goals()).length >= 100) throw new FinanceError("Archive an old goal first. Up to 100 unarchived goals are supported.");
      await tx.saveGoal(next, create);
      if (action === "goal.update") for (const reservation of rows.filter(row => !row.releasedAt)) {
        const updated = { ...reservation, name: next.name, dueDate: next.targetDate, version: reservation.version + 1 };
        await tx.saveReservation(updated, false); await tx.audit(updated.id, "goal.metadata", reservation, updated);
      }
      await tx.audit(next.id, action, current, next); resultId = next.id;
    } else if (action === "warning.dismiss") {
      const warning = await tx.warning(id(input)); if (!warning) throw new FinanceError("Warning not found.", 404);
      await tx.dismissWarning(warning.id); await tx.audit(warning.id, action, warning, { ...warning, dismissedAt: now }); resultId = warning.id;
    } else throw new FinanceError("Unknown financial planning operation.");
    const result = { id: resultId, message: "Your changes are saved. Tracked wallet balances are unchanged." };
    await tx.saveOperation(key, hash, result); return result;
  });
}
