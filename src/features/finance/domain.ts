import { addMoney } from "../../lib/money/index.ts";
export { walletTypes, localToday, validDate } from "../onboarding/domain.ts";

export type WalletType = "CASH" | "EWALLET" | "BANK" | "SAVINGS" | "CUSTOM";
export type EntryType = "INCOME" | "EXPENSE" | "TRANSFER" | "ADJUSTMENT";
export const icons = ["wallet", "cash", "phone", "bank", "piggy", "tag", "food", "transport", "gift"];
export const colors = ["green", "slate", "coral", "lime"];
export const expenseDefaults = ["Food & Drinks", "Transportation", "Groceries", "Shopping", "Bills & Utilities", "School", "Health", "Entertainment", "Personal Care", "Family", "Other"];
export const incomeDefaults = ["Allowance", "Salary", "Freelance", "Business", "Gift", "Refund", "Other Income"];
export type WalletRecord = { id: string; userId: string; name: string; type: WalletType; openingBalanceCentavos: bigint; includeInSpendable: boolean; icon: string; archivedAt: string | null; version: number };
export type CategoryRecord = { id: string; userId: string; name: string; isIncome: boolean; icon: string; color: string; archivedAt: string | null; version: number };
export type EntryRecord = { id: string; userId: string; walletId: string; destinationWalletId: string | null; categoryId: string | null; type: EntryType; amountCentavos: bigint; merchant: string; note: string; occurredAt: string; createdAt: string; deletedAt: string | null; version: number; previousBalanceCentavos: bigint | null; targetBalanceCentavos: bigint | null };
export type MutationResult = { id: string; message: string };
export class FinanceError extends Error {
  status: number; fields?: Record<string, string>;
  constructor(message: string, status = 400, fields?: Record<string, string>) { super(message); this.status = status; this.fields = fields; }
}
export function effect(entry: Pick<EntryRecord, "type" | "walletId" | "destinationWalletId" | "amountCentavos" | "deletedAt">, walletId: string): bigint {
  if (entry.deletedAt) return 0n;
  if (entry.type === "TRANSFER" && entry.destinationWalletId === walletId) return entry.amountCentavos;
  if (entry.walletId !== walletId) return 0n;
  return entry.type === "EXPENSE" || entry.type === "TRANSFER" ? -entry.amountCentavos : entry.amountCentavos;
}
export function calculateBalance(wallet: Pick<WalletRecord, "id" | "openingBalanceCentavos">, entries: EntryRecord[]) {
  return entries.reduce((sum, entry) => addMoney(sum, effect(entry, wallet.id)), wallet.openingBalanceCentavos);
}
/** Date-only accounting: every effective day's closing balance must remain nonnegative. */
export function assertTimeline(wallet: Pick<WalletRecord, "id" | "openingBalanceCentavos">, entries: EntryRecord[]) {
  const days = new Map<string, bigint>();
  for (const entry of entries) days.set(entry.occurredAt, addMoney(days.get(entry.occurredAt) ?? 0n, effect(entry, wallet.id)));
  let balance = wallet.openingBalanceCentavos;
  for (const [, amount] of [...days].sort(([a], [b]) => a.localeCompare(b))) {
    balance = addMoney(balance, amount);
    if (balance < 0n) throw new FinanceError("This change would leave insufficient funds on a recorded date. Correct the history or reconcile your wallet first.");
  }
  if (balance < 0n) throw new FinanceError("This wallet has a negative balance. Reconcile it before spending.");
}
export type FinanceTransaction = {
  wallet(id: string): Promise<WalletRecord | null>;
  category(id: string): Promise<CategoryRecord | null>;
  entry(id: string): Promise<EntryRecord | null>;
  balance(walletId: string): Promise<bigint>;
  reserved(walletId: string): Promise<bigint>;
  isBillPayment(entryId: string): Promise<boolean>;
  assertSolvent(walletIds: string[]): Promise<void>;
  saveWallet(wallet: WalletRecord, create: boolean): Promise<void>;
  saveCategory(category: CategoryRecord, create: boolean): Promise<void>;
  saveEntry(entry: EntryRecord, create: boolean): Promise<void>;
  audit(entityId: string, action: string, before: unknown, after: unknown): Promise<void>;
  operation(key: string): Promise<{ requestHash: string; result: MutationResult } | null>;
  saveOperation(key: string, requestHash: string, result: MutationResult): Promise<void>;
};
export type FinanceRepository = { transaction<T>(owner: string, work: (tx: FinanceTransaction) => Promise<T>): Promise<T> };
export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
