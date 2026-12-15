import { createHash, randomUUID } from "node:crypto";
import { validateMoneyAmount, MAX_INPUT_CENTAVOS, subtractMoney } from "../../lib/money/index.ts";
import { FinanceError, walletTypes, icons, colors, localToday, validDate, uuidPattern, type FinanceRepository, type EntryRecord, type CategoryRecord, type WalletRecord, type EntryType } from "./domain.ts";

function text(input: Record<string, unknown>, key: string, max: number, required = false) {
  const value = input[key] ?? "";
  if (typeof value !== "string" || value.trim().length > max || (required && !value.trim())) throw new FinanceError(`Check ${key}.`, 400, { [key]: `Enter ${required ? "1–" : "up to "}${max} characters.` });
  return value.trim();
}
function id(input: Record<string, unknown>, key = "id") {
  if (typeof input[key] !== "string" || !uuidPattern.test(input[key])) throw new FinanceError("Select a valid record.", 400, { [key]: "Choose a valid record." });
  return input[key] as string;
}
function amount(input: Record<string, unknown>, key: string, positive = true) {
  try { return validateMoneyAmount(input[key], positive); }
  catch { throw new FinanceError("Check the entered amount.", 400, { [key]: "Enter a valid peso amount with up to two decimals, no commas, and greater than zero where required." }); }
}
function version(input: Record<string, unknown>, current: number) {
  if (input.version !== current) throw new FinanceError("This record changed. Refresh before editing it again.", 409);
}
function active(record: WalletRecord | CategoryRecord | null) {
  if (!record) throw new FinanceError("This record is unavailable.", 404);
  if (record.archivedAt) throw new FinanceError("Restore the archived wallet or category before using it.");
  return record;
}
function bool(input: Record<string, unknown>, key: string) {
  if (typeof input[key] !== "boolean") throw new FinanceError("Choose a valid preference.", 400, { [key]: "Choose a valid preference." });
  return input[key] as boolean;
}
function choice(input: Record<string, unknown>, key: string, options: readonly string[], fallback?: string) {
  const value = input[key] ?? fallback;
  if (typeof value !== "string" || !options.includes(value)) throw new FinanceError("Choose a supported option.", 400, { [key]: "Choose an option from the list." });
  return value;
}
export async function executeFinance(repository: FinanceRepository, owner: string | null, input: Record<string, unknown>, today = localToday()) {
  if (!owner) throw new FinanceError("Please log in to continue.", 401);
  const key = id(input, "key");
  const action = text(input, "action", 40, true);
  const canonical = JSON.stringify(Object.fromEntries(Object.keys(input).filter(k => k !== "key" && k !== "userId").sort().map(k => [k, input[k]])));
  const hash = createHash("sha256").update(canonical).digest("hex");
  return repository.transaction(owner, async tx => {
    const previous = await tx.operation(key);
    if (previous) {
      if (previous.requestHash !== hash) throw new FinanceError("That submission key was already used for different details. Start a new submission.", 409);
      return previous.result;
    }
    const now = new Date().toISOString();
    let resultId = "";
    if (action.startsWith("wallet.")) {
      const create = action === "wallet.create";
      const current = create ? null : await tx.wallet(id(input));
      if (!create && !current) throw new FinanceError("Wallet not found.", 404);
      if (current) version(input, current.version);
      let next: WalletRecord;
      if (action === "wallet.archive" || action === "wallet.restore") {
        if (action === "wallet.archive" && await tx.reserved(current!.id) > 0n) throw new FinanceError("Release this wallet's funded reservations before archiving it.");
        next = { ...current!, archivedAt: action === "wallet.archive" ? now : null, version: current!.version + 1 };
      } else if (create || action === "wallet.update") {
        if (!create && (input.openingBalance !== undefined || input.openingBalanceCentavos !== undefined)) throw new FinanceError("Opening balances are fixed. Use Reconcile balance to record a correction.");
        next = { id: current?.id ?? randomUUID(), userId: owner, name: text(input, "name", 80, true), type: choice(input, "type", [...Object.keys(walletTypes), "OTHER"]) as WalletRecord["type"], icon: choice(input, "icon", icons, "wallet"), includeInSpendable: bool(input, "includeInSpendable"), openingBalanceCentavos: current?.openingBalanceCentavos ?? amount(input, "openingBalance", false), archivedAt: current?.archivedAt ?? null, version: current ? current.version + 1 : 0 };
        if ((next.type as string) === "OTHER") next.type = "CUSTOM";
      } else throw new FinanceError("Unknown wallet operation.");
      await tx.saveWallet(next, create); await tx.audit(next.id, action, current, next); resultId = next.id;
    } else if (action.startsWith("category.")) {
      const create = action === "category.create";
      const current = create ? null : await tx.category(id(input));
      if (!create && !current) throw new FinanceError("Category not found.", 404);
      if (current) version(input, current.version);
      let next: CategoryRecord;
      if (action === "category.archive" || action === "category.restore") next = { ...current!, archivedAt: action === "category.archive" ? now : null, version: current!.version + 1 };
      else if (create || action === "category.update") {
        const isIncome = bool(input, "isIncome");
        if (current && current.isIncome !== isIncome) throw new FinanceError("Category type cannot change. Create a new category instead.");
        next = { id: current?.id ?? randomUUID(), userId: owner, name: text(input, "name", 80, true), isIncome, icon: choice(input, "icon", icons, "tag"), color: choice(input, "color", colors, "green"), archivedAt: current?.archivedAt ?? null, version: current ? current.version + 1 : 0 };
      } else throw new FinanceError("Unknown category operation.");
      await tx.saveCategory(next, create); await tx.audit(next.id, action, current, next); resultId = next.id;
    } else if (action === "reconcile") {
      const wallet = active(await tx.wallet(id(input, "walletId")));
      const current = await tx.balance(wallet.id);
      if (typeof input.expectedBalanceCentavos !== "string" || !/^-?\d{1,19}$/.test(input.expectedBalanceCentavos) || BigInt(input.expectedBalanceCentavos) !== current) throw new FinanceError("Your balance changed. Refresh and review the correction again.", 409);
      const target = amount(input, "targetBalance", false);
      if (target < await tx.reserved(wallet.id)) throw new FinanceError("The actual balance is below reserved funds. Reduce or release reservations before reconciling.");
      const adjustment = subtractMoney(target, current);
      if (adjustment === 0n) throw new FinanceError("Your balance already matches. No correction is needed.");
      if (adjustment > MAX_INPUT_CENTAVOS || adjustment < -MAX_INPUT_CENTAVOS) throw new FinanceError("Reconciliation difference exceeds the supported transaction limit.");
      const next: EntryRecord = { id: randomUUID(), userId: owner, walletId: wallet.id, destinationWalletId: null, categoryId: null, type: "ADJUSTMENT", amountCentavos: adjustment, merchant: "Balance reconciliation", note: text(input, "reason", 500), occurredAt: today, createdAt: now, deletedAt: null, version: 0, previousBalanceCentavos: current, targetBalanceCentavos: target };
      await tx.saveEntry(next, true); await tx.audit(next.id, action, null, next); resultId = next.id;
      // Reconciliation explicitly repairs an existing discrepancy; old historical shortfalls remain visible.
    } else if (["transaction.create", "transaction.update", "transaction.delete"].includes(action)) {
      const create = action === "transaction.create";
      const current = create ? null : await tx.entry(id(input));
      if (!create && (!current || current.deletedAt)) throw new FinanceError("Transaction not found or already removed.", 404);
      if (current) {
        if (await tx.isBillPayment(current.id)) throw new FinanceError("Manage this bill payment from Bills. Reverse it there before recording a correction.");
        version(input, current.version);
        if (current.type === "ADJUSTMENT") throw new FinanceError("Reconciliations are permanent audit records. Record a new reconciliation to correct one.");
        active(await tx.wallet(current.walletId));
        if (current.destinationWalletId) active(await tx.wallet(current.destinationWalletId));
      }
      let next: EntryRecord;
      if (action === "transaction.delete") next = { ...current!, deletedAt: now, version: current!.version + 1 };
      else {
        const type = choice(input, "type", ["INCOME", "EXPENSE", "TRANSFER"]) as EntryType;
        if (current && current.type !== type) throw new FinanceError("Transaction type cannot change. Remove it and create the correct type.");
        const wallet = active(await tx.wallet(id(input, "walletId")));
        let destinationWalletId: string | null = null;
        let categoryId: string | null = null;
        if (type === "TRANSFER") {
          destinationWalletId = active(await tx.wallet(id(input, "destinationWalletId"))).id;
          if (destinationWalletId === wallet.id) throw new FinanceError("Choose two different wallets.", 400, { destinationWalletId: "Choose a different destination wallet." });
        } else {
          const category = await tx.category(id(input, "categoryId"));
          if (!category || category.isIncome !== (type === "INCOME")) throw new FinanceError("Choose a category matching this transaction type.", 400, { categoryId: "Choose a valid category for this type." });
          if (category.archivedAt && category.id !== current?.categoryId) throw new FinanceError("Choose an active category.");
          categoryId = category.id;
        }
        const occurredAt = text(input, "occurredAt", 10, true);
        if (!validDate(occurredAt) || occurredAt > today) throw new FinanceError("Choose a valid date up to today.", 400, { occurredAt: "Future transactions belong in plans. Choose today or a past date." });
        next = { id: current?.id ?? randomUUID(), userId: owner, walletId: wallet.id, destinationWalletId, categoryId, type, amountCentavos: amount(input, "amount"), merchant: text(input, "merchant", 120), note: text(input, "note", 500), occurredAt, createdAt: current?.createdAt ?? now, deletedAt: null, version: current ? current.version + 1 : 0, previousBalanceCentavos: null, targetBalanceCentavos: null };
      }
      await tx.saveEntry(next, create);
      await tx.assertSolvent([...new Set([next.walletId, next.destinationWalletId, current?.walletId, current?.destinationWalletId].filter((value): value is string => !!value))]);
      await tx.audit(next.id, action, current, next); resultId = next.id;
    } else throw new FinanceError("Unknown financial operation.");
    const result = { id: resultId, message: action === "reconcile" ? "Balance reconciled. Your correction is recorded." : "Your changes are saved." };
    await tx.saveOperation(key, hash, result);
    return result;
  });
}
