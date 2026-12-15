import { divideCentavos, validateMoneyAmount } from "../../lib/money/index.ts";
import { FinanceError, validDate } from "../finance/domain.ts";

export type PlanningWallet = { id: string; name: string; balanceCentavos: string; includeInSpendable: boolean; archivedAt: string | null };
export type ReservationView = { id: string; userId: string; walletId: string; goalId?: string | null; name: string; amountCentavos: string; fundedCentavos: string; dueDate: string | null; note: string; releasedAt: string | null; version: number };
export type CycleView = { id: string; userId: string; name: string; startDate: string; endDate: string; walletIds: string[]; closedAt: string | null; closingSnapshot: Guide | null; version: number };
export type Guide = { asOf: string; status: "ACTIVE" | "UPCOMING" | "EXPIRED" | "CLOSED" | "NO_WALLETS" | "SHORTFALL"; eligibleCentavos: string; reservedCentavos: string; availableCentavos: string; dailyCentavos: string | null; remainingDays: number; totalDays: number; elapsedDays: number; eligibleWalletIds: string[] };

const ordinal = (day: string) => {
  if (!validDate(day)) throw new FinanceError("Choose a valid calendar date.");
  return Math.floor(new Date(`${day}T00:00:00Z`).getTime() / 86_400_000);
};
export function cycleDays(start: string, end: string, today: string) {
  const first = ordinal(start), last = ordinal(end), now = ordinal(today);
  if (last < first || last - first > 365) throw new FinanceError("Choose an ordered period of up to 366 days.");
  const totalDays = last - first + 1;
  return { totalDays, remainingDays: Math.max(0, last - Math.max(first, now) + 1), elapsedDays: Math.max(0, Math.min(totalDays, now - first)) };
}
export function reservedFor(walletId: string, reservations: ReservationView[]) {
  return reservations.filter(row => row.walletId === walletId && !row.releasedAt).reduce((sum, row) => sum + BigInt(row.fundedCentavos), 0n);
}
export function budgetGuide(cycle: CycleView, wallets: PlanningWallet[], reservations: ReservationView[], today: string): Guide {
  if (cycle.closedAt && cycle.closingSnapshot) return { ...cycle.closingSnapshot, status: "CLOSED" };
  const days = cycleDays(cycle.startDate, cycle.endDate, today);
  const eligible = wallets.filter(wallet => cycle.walletIds.includes(wallet.id) && !wallet.archivedAt && wallet.includeInSpendable);
  // Aggregate totals may span multiple bigint wallets. JavaScript bigint remains exact without a per-wallet cap here.
  const funds = eligible.reduce((sum, wallet) => sum + BigInt(wallet.balanceCentavos), 0n);
  const reserved = eligible.reduce((sum, wallet) => sum + reservedFor(wallet.id, reservations), 0n);
  const available = funds - reserved;
  const status = today < cycle.startDate ? "UPCOMING" : !days.remainingDays ? "EXPIRED" : !eligible.length ? "NO_WALLETS" : available < 0n ? "SHORTFALL" : "ACTIVE";
  return { asOf: today, status, eligibleCentavos: funds.toString(), reservedCentavos: reserved.toString(), availableCentavos: available.toString(), dailyCentavos: ["ACTIVE", "SHORTFALL"].includes(status) ? divideCentavos(available, days.remainingDays).toString() : null, ...days, eligibleWalletIds: eligible.map(wallet => wallet.id) };
}

export type SimulationInput = { name: string; price: string; walletId: string; purchaseDate: string };
export function validateSimulation(input: Record<string, unknown>, today: string): SimulationInput {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name || name.length > 80) throw new FinanceError("Give the purchase a name of up to 80 characters.");
  try { validateMoneyAmount(input.price); } catch { throw new FinanceError("Enter a positive price with up to two decimals and no commas."); }
  const purchaseDate = input.purchaseDate || today;
  if (typeof purchaseDate !== "string" || !validDate(purchaseDate) || purchaseDate < today) throw new FinanceError("Choose today or a future purchase date.");
  if (typeof input.walletId !== "string") throw new FinanceError("Choose a source wallet.");
  return { name, price: input.price as string, walletId: input.walletId, purchaseDate };
}
export function simulatePurchase(input: SimulationInput, wallets: PlanningWallet[], reservations: ReservationView[], cycle: CycleView | null, today: string) {
  const wallet = wallets.find(row => row.id === input.walletId && !row.archivedAt);
  if (!wallet) throw new FinanceError("Wallet not found or archived.", 404);
  const price = validateMoneyAmount(input.price);
  const balance = BigInt(wallet.balanceCentavos), reserved = reservedFor(wallet.id, reservations), available = balance - reserved;
  const walletAfter = balance - price, availableAfter = available - price;
  const before = cycle && !cycle.closedAt ? budgetGuide(cycle, wallets, reservations, today) : null;
  const onDate = cycle && !cycle.closedAt ? budgetGuide(cycle, wallets, reservations, input.purchaseDate) : null;
  const participates = !!onDate?.eligibleWalletIds.includes(wallet.id);
  const revised = participates && onDate?.dailyCentavos !== null ? divideCentavos(BigInt(onDate!.availableCentavos) - price, onDate!.remainingDays).toString() : null;
  const outcome = walletAfter < 0n ? "EXCEEDS_BALANCE" : availableAfter < 0n ? "USES_RESERVED" : participates && revised !== null && onDate?.dailyCentavos !== null && price > BigInt(onDate!.dailyCentavos!) ? "REDUCES_FLEXIBILITY" : "FITS";
  return { name: input.name, purchaseDate: input.purchaseDate, outcome, walletBalanceCentavos: balance.toString(), walletReservedCentavos: reserved.toString(), walletAvailableCentavos: available.toString(), walletAfterCentavos: walletAfter.toString(), availableAfterCentavos: availableAfter.toString(), currentDailyCentavos: before?.dailyCentavos ?? null, revisedDailyCentavos: revised, cycleAvailableCentavos: before?.availableCentavos ?? null, cycleAvailableAfterCentavos: participates ? (BigInt(onDate!.availableCentavos) - price).toString() : null, remainingDays: onDate?.remainingDays ?? 0, affectsCycle: participates, canCover: walletAfter >= 0n, shortfall: availableAfter < 0n || (participates && BigInt(onDate!.availableCentavos) - price < 0n) };
}
export type SimulationResult = ReturnType<typeof simulatePurchase>;
