import { createHash, randomUUID } from "node:crypto";
import { validateMoneyAmount } from "../../lib/money/index.ts";
import { FinanceError, uuidPattern, validDate, type FinanceTransaction, type MutationResult } from "../finance/domain.ts";
import { budgetGuide, cycleDays, reservedFor, type CycleView, type PlanningWallet, type ReservationView } from "./domain.ts";

export type PlanningTransaction = FinanceTransaction & {
  wallets(): Promise<PlanningWallet[]>;
  activeCycle(): Promise<CycleView | null>;
  cycle(id: string): Promise<CycleView | null>;
  saveCycle(row: CycleView, create: boolean): Promise<void>;
  reservations(): Promise<ReservationView[]>;
  reservation(id: string): Promise<ReservationView | null>;
  saveReservation(row: ReservationView, create: boolean): Promise<void>;
};
export type PlanningRepository = { transaction<T>(owner: string, work: (tx: PlanningTransaction) => Promise<T>): Promise<T> };
const text = (input: Record<string, unknown>, key: string, max: number, required = true) => {
  const value = input[key] ?? "";
  if (typeof value !== "string" || value.trim().length > max || (required && !value.trim())) throw new FinanceError(`Check ${key}.`, 400, { [key]: `Enter ${required ? "1 to" : "up to"} ${max} characters.` });
  return value.trim();
};
const id = (input: Record<string, unknown>, key = "id") => {
  if (typeof input[key] !== "string" || !uuidPattern.test(input[key])) throw new FinanceError("Choose a valid record.", 400, { [key]: "Choose a valid record." });
  return input[key] as string;
};
const money = (input: Record<string, unknown>, key: string, positive = true) => {
  try { return validateMoneyAmount(input[key], positive).toString(); } catch { throw new FinanceError("Check the amount.", 400, { [key]: "Enter a valid peso amount with up to two decimals and no commas." }); }
};
function checkVersion(input: Record<string, unknown>, version: number) {
  if (input.version !== version) throw new FinanceError("This plan changed. Refresh before editing it again.", 409);
}
export async function executePlanning(repository: PlanningRepository, owner: string | null, input: Record<string, unknown>, today: string): Promise<MutationResult> {
  if (!owner) throw new FinanceError("Please log in again.", 401);
  const key = id(input, "key"), action = text(input, "action", 40);
  const hash = createHash("sha256").update(JSON.stringify(Object.fromEntries(Object.keys(input).filter(k => k !== "key" && k !== "userId").sort().map(k => [k, input[k]])))).digest("hex");
  return repository.transaction(owner, async tx => {
    const previous = await tx.operation(key);
    if (previous) {
      if (previous.requestHash !== hash) throw new FinanceError("This submission key was already used with different details.", 409);
      return previous.result;
    }
    let resultId: string;
    const now = new Date().toISOString();
    if (["cycle.create", "cycle.update", "cycle.close", "cycle.restart"].includes(action)) {
      const current = action === "cycle.create" ? null : await tx.cycle(id(input));
      if (action !== "cycle.create" && !current) throw new FinanceError("Budget cycle not found.", 404);
      if (current) {
        checkVersion(input, current.version);
        if (current.closedAt) throw new FinanceError("This cycle is closed. Create a new one instead.");
      }
      if ((action === "cycle.create" || action === "cycle.restart") && (await tx.activeCycle())?.id !== current?.id) throw new FinanceError("Close or restart your existing cycle first.", 409);
      if (action === "cycle.close" || action === "cycle.restart") {
        const snapshot = budgetGuide(current!, await tx.wallets(), await tx.reservations(), today);
        const closed = { ...current!, closedAt: now, closingSnapshot: snapshot, version: current!.version + 1 };
        await tx.saveCycle(closed, false); await tx.audit(closed.id, "cycle.close", current, closed);
        resultId = closed.id;
      } else resultId = current?.id ?? randomUUID();
      if (action !== "cycle.close") {
        const name = text(input, "name", 80), startDate = text(input, "startDate", 10), endDate = text(input, "endDate", 10);
        cycleDays(startDate, endDate, today);
        if (endDate < today) throw new FinanceError("End your new or edited cycle today or later.", 400, { endDate: "Choose today or a future date." });
        if (!Array.isArray(input.walletIds) || !input.walletIds.length || input.walletIds.length > 100 || input.walletIds.some(value => typeof value !== "string" || !uuidPattern.test(value)) || new Set(input.walletIds).size !== input.walletIds.length) throw new FinanceError("Select between 1 and 100 different wallets.", 400, { walletIds: "Choose at least one eligible wallet." });
        for (const walletId of input.walletIds as string[]) {
          const wallet = await tx.wallet(walletId);
          if (!wallet || wallet.archivedAt || !wallet.includeInSpendable) throw new FinanceError("Choose your active wallets included in spending calculations.", 400, { walletIds: "A selected wallet is unavailable or excluded from spending." });
        }
        const create = action !== "cycle.update";
        const next: CycleView = { id: create ? randomUUID() : current!.id, userId: owner, name, startDate, endDate, walletIds: input.walletIds as string[], closedAt: null, closingSnapshot: null, version: create ? 0 : current!.version + 1 };
        await tx.saveCycle(next, create); await tx.audit(next.id, action, create ? null : current, next); resultId = next.id;
      }
    } else if (["reservation.create", "reservation.update", "reservation.release"].includes(action)) {
      const create = action === "reservation.create";
      const current = create ? null : await tx.reservation(id(input));
      if (!create && !current) throw new FinanceError("Reservation not found.", 404);
      if (current?.goalId) throw new FinanceError("Manage savings allocations from the Savings goal page so contribution history stays consistent.");
      if (current) { checkVersion(input, current.version); if (current.releasedAt) throw new FinanceError("This reservation is already released.", 409); }
      let next: ReservationView;
      if (action === "reservation.release") next = { ...current!, releasedAt: now, version: current!.version + 1 };
      else {
        const walletId = id(input, "walletId"), wallet = await tx.wallet(walletId);
        if (!wallet || wallet.archivedAt) throw new FinanceError("Choose one of your active wallets.", 400, { walletId: "Choose an active wallet." });
        const reservations = await tx.reservations();
        if (create && reservations.length >= 200) throw new FinanceError("You can have up to 200 active reservations. Release an old reservation first.");
        const amountCentavos = money(input, "amount"), fundedCentavos = money(input, "fundedAmount", false);
        if (BigInt(fundedCentavos) > BigInt(amountCentavos)) throw new FinanceError("Funding cannot exceed the planned amount.", 400, { fundedAmount: "Fund up to the planned amount." });
        const otherFunding = reservedFor(walletId, reservations.filter(row => row.id !== current?.id));
        if (BigInt(fundedCentavos) > 0n && otherFunding + BigInt(fundedCentavos) > await tx.balance(walletId)) throw new FinanceError("That wallet does not have enough unreserved funds. Reduce funding or release another reservation.", 400, { fundedAmount: "Funding exceeds this wallet's unreserved balance." });
        const dueDate = text(input, "dueDate", 10, false) || null;
        if (dueDate && !validDate(dueDate)) throw new FinanceError("Choose a valid due date.");
        next = { id: current?.id ?? randomUUID(), userId: owner, walletId, name: text(input, "name", 80), amountCentavos, fundedCentavos, dueDate, note: text(input, "note", 500, false), releasedAt: null, version: current ? current.version + 1 : 0 };
      }
      await tx.saveReservation(next, create); await tx.audit(next.id, action, current, next); resultId = next.id;
    } else throw new FinanceError("Unknown planning operation.");
    const result = { id: resultId, message: "Your plan is saved. Wallet balances have not changed." };
    await tx.saveOperation(key, hash, result);
    return result;
  });
}
