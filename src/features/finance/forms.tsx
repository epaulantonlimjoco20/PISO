"use client";
import { Children, cloneElement, isValidElement, useEffect, useId, useRef, useState, type ReactElement, type InputHTMLAttributes } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Plus, X, LoaderCircle, Wallet, Banknote, Smartphone, Landmark, PiggyBank, Tag, Utensils, Bus, Gift } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPeso, formatCentavos } from "@/lib/money";
import { walletTypes, icons, colors } from "./domain";
import type { FinanceOptions, EntryView, WalletView } from "./read";
import { useOnline } from "@/components/pwa/pwa-provider";
import { setupModalDialog } from "@/lib/dialog";
import { CategorySuggestionControl } from "./category-suggestion";

export function FinanceIcon({ name }: { name: string }) {
  const iconMap: Record<string, typeof Wallet> = { wallet: Wallet, cash: Banknote, phone: Smartphone, bank: Landmark, piggy: PiggyBank, tag: Tag, food: Utensils, transport: Bus, gift: Gift };
  const Icon = iconMap[name] ?? Wallet;
  return <Icon size={20} />;
}
type Fields = Record<string, string>;
function Field({ name, label, error, children, hint }: { name: string; label: string; error?: string; children: React.ReactNode; hint?: string }) {
  const unique = useId(); const errorId = `${unique}-${name}-error`, controlId = `${unique}-control`, hintId = `${unique}-hint`;
  const describedBy = [error ? errorId : "", hint ? hintId : ""].filter(Boolean).join(" ") || undefined;
  return <div className="field"><label className="field-label" htmlFor={controlId}>{label}</label>{Children.map(children, child => isValidElement(child) && typeof child.type === "string" && ["input", "select", "textarea"].includes(child.type) && (child.props as InputHTMLAttributes<HTMLInputElement>).type !== "hidden" ? cloneElement(child as ReactElement<InputHTMLAttributes<HTMLInputElement>>, { id: controlId, "aria-label": label, "aria-invalid": !!error, "aria-describedby": describedBy }) : child)}{error && <span className="field-error" id={errorId}>{error}</span>}{hint && <span className="field-hint" id={hintId}>{hint}</span>}</div>;
}
export function MutationForm({ action, initial = {}, children, onSuccess, onReset, submitLabel = "Save", confirm = false, endpoint = "/api/finance" }: { action: string; initial?: Record<string, unknown>; children: (fields: Fields) => React.ReactNode; onSuccess?: (id: string) => void; onReset?: () => void; submitLabel?: string; confirm?: boolean; endpoint?: string }) {
  const [busy, setBusy] = useState(false); const [fields, setFields] = useState<Fields>({}); const [error, setError] = useState(""); const [message, setMessage] = useState("");
  const key = useRef(""); const lock = useRef(false); const router = useRouter(); const feedback = useRef<HTMLDivElement>(null);
  const online = useOnline();
  useEffect(() => { if (error) feedback.current?.focus(); }, [error]);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (lock.current) return;
    if (!navigator.onLine) { setError("Connect to the internet before saving. Your details have not been submitted."); return; }
    const form = event.currentTarget; const data = new FormData(form);
    if (confirm && data.get("confirmed") !== "on") { setError("Confirm the details before saving."); return; }
    const input: Record<string, unknown> = { ...initial, ...Object.fromEntries(data), action, key: key.current || (key.current = crypto.randomUUID()) };
    if (action === "wallet.create" || action === "wallet.update") input.includeInSpendable = data.get("includeInSpendable") === "on";
    if (action === "category.create" || action === "category.update") input.isIncome = data.get("isIncome") === "true";
    if (action.startsWith("cycle.") && action !== "cycle.close") input.walletIds = data.getAll("walletIds");
    if (action === "budget.create" || action === "budget.update") { input.thresholds = data.getAll("thresholds").map(Number); input.notificationsEnabled = data.get("notificationsEnabled") === "on"; }
    if (action === "bill.create" || action === "bill.update") { input.reminderDays = Number(data.get("reminderDays")); input.remindersEnabled = data.get("remindersEnabled") === "on"; }
    if (action === "occurrence.pay") input.useReservation = data.get("useReservation") === "on";
    if (action === "payment.reverse") input.restoreReservation = data.get("restoreReservation") === "on";
    if (action === "notification.preferences") for (const name of ["billNotifications", "budgetNotifications", "milestoneNotifications"]) input[name] = data.get(name) === "on";
    delete input.confirmed;
    lock.current = true; setBusy(true); setError(""); setFields({}); setMessage("");
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "We couldn’t save this change."); setFields(result.fields || {}); feedback.current?.focus(); }
      else { setMessage(result.message); key.current = ""; router.refresh(); if (onSuccess) onSuccess(result.id); else form.reset(); }
    } catch { setError("We couldn’t confirm this save. Keep these details and retry; the same submission won’t be charged twice."); }
    finally { lock.current = false; setBusy(false); }
  }
  return <form method="post" onSubmit={submit} onReset={onReset} noValidate className="finance-form" aria-busy={busy}><div ref={feedback} tabIndex={-1}>{error && <p className="form-error" role="alert">{error}</p>}{message && <p className="notice" role="status">{message}</p>}</div><fieldset className="form-fields" disabled={busy}>{children(fields)}{confirm && <label className="choice"><input type="checkbox" name="confirmed" required />I’ve reviewed these details and want to continue.</label>}{!online && <p className="notice" role="status">Connect to save. Keep this form open to retain your entries.</p>}<Button type="submit" disabled={busy || !online}>{busy && <LoaderCircle size={16} className="loading-spin" aria-hidden="true" />}{busy ? "Saving…" : submitLabel}</Button></fieldset></form>;
}
export function FinanceDialog({ title, trigger, children, secondary = false }: { title: string; trigger: string; children: (close: () => void) => React.ReactNode; secondary?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null); const triggerRef = useRef<HTMLSpanElement>(null); const heading = useId(); const [open, setOpen] = useState(false); const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!open) return;
    const element = dialog.current, button = triggerRef.current?.querySelector("button");
    if (element) return setupModalDialog(element, button ?? null);
  }, [open]);
  function close() { setOpen(false); }
  return <><span className="dialog-trigger" ref={triggerRef}><Button variant={secondary ? "secondary" : "default"} aria-haspopup="dialog" onClick={() => { setSaved(false); setOpen(true); }}>{!secondary && <Plus size={16} aria-hidden="true" />}{trigger}</Button></span>{saved && <span className="field-hint" role="status">Your changes are saved.</span>}<dialog className="finance-dialog" ref={dialog} aria-labelledby={heading} onCancel={() => setOpen(false)} onClose={() => setOpen(false)}><header><h2 id={heading}>{title}</h2><Button variant="ghost" size="icon" aria-label="Close dialog" onClick={close}><X size={20} aria-hidden="true" /></Button></header>{open && children(() => { setSaved(true); close(); })}</dialog></>;
}
export function WalletForm({ wallet, onSuccess, hideBalances = false }: { wallet?: WalletView; onSuccess?: (id: string) => void; hideBalances?: boolean }) {
  const prefix = useId();
  return <MutationForm action={wallet ? "wallet.update" : "wallet.create"} initial={wallet ? { id: wallet.id, version: wallet.version } : {}} onSuccess={onSuccess} submitLabel={wallet ? "Save wallet" : "Create wallet"}>{fields => <>
    <Field name={`${prefix}-name`} label="Wallet name" error={fields.name}><input name="name" defaultValue={wallet?.name} required maxLength={80} autoComplete="off" aria-invalid={!!fields.name} /></Field>
    <div className="form-columns"><Field name={`${prefix}-type`} label="Wallet type" error={fields.type}><select name="type" defaultValue={wallet?.type ?? "CASH"}>{Object.entries(walletTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field><Field name={`${prefix}-icon`} label="Wallet icon" error={fields.icon}><select name="icon" defaultValue={wallet?.icon ?? "wallet"}>{icons.slice(0, 5).map(icon => <option key={icon}>{icon}</option>)}</select></Field></div>
    {!wallet ? <Field name={`${prefix}-opening`} label="Opening balance (PHP)" error={fields.openingBalance} hint="This initial amount is not income."><input name="openingBalance" defaultValue="0.00" inputMode="decimal" required /></Field> : <p className="notice">Opening balance: {hideBalances ? "••••••" : formatPeso(wallet.openingBalanceCentavos)}. Use Reconcile balance to record a correction.</p>}
    <label className="choice"><input type="checkbox" name="includeInSpendable" defaultChecked={wallet?.includeInSpendable ?? true} />Include in spending calculations</label><p className="field-hint">These are manually tracked labels. No bank or e-wallet is connected.</p>
  </>}</MutationForm>;
}
export function WalletArchive({ wallet }: { wallet: WalletView }) {
  return <FinanceDialog title={wallet.archivedAt ? "Restore wallet" : "Archive wallet"} trigger={wallet.archivedAt ? "Restore wallet" : "Archive wallet"} secondary>{close => <MutationForm action={wallet.archivedAt ? "wallet.restore" : "wallet.archive"} initial={{ id: wallet.id, version: wallet.version }} onSuccess={close} submitLabel={wallet.archivedAt ? "Restore wallet" : "Archive wallet"} confirm>{() => <p className="muted">{wallet.archivedAt ? "This wallet will return to active selection and dashboard balances." : "This wallet’s balance will leave active dashboard totals. All history stays in reports. Restore it before recording or editing its transactions."}</p>}</MutationForm>}</FinanceDialog>;
}
export function ReconcileForm({ wallet, onSuccess, hideBalances = false }: { wallet: WalletView; onSuccess?: (id: string) => void; hideBalances?: boolean }) {
  const [target, setTarget] = useState(""); let difference = "Enter the actual amount to preview the adjustment.";
  if (/^(0|[1-9]\d{0,12})(?:\.\d{1,2})?$/.test(target)) { const [pesos, cents = ""] = target.split("."); const delta = BigInt(pesos) * 100n + BigInt(cents.padEnd(2, "0")) - BigInt(wallet.balanceCentavos); difference = `Adjustment: ${hideBalances ? "••••••" : formatPeso(delta)}`; }
  return <MutationForm action="reconcile" initial={{ walletId: wallet.id, expectedBalanceCentavos: wallet.balanceCentavos }} onSuccess={onSuccess} submitLabel="Confirm reconciliation" confirm>{fields => <><p>Current calculated balance: <strong className="money">{hideBalances ? "••••••" : formatPeso(BigInt(wallet.balanceCentavos))}</strong></p><Field name="targetBalance" label="Actual balance (PHP)" error={fields.targetBalance}><input name="targetBalance" inputMode="decimal" value={target} onChange={event => setTarget(event.target.value)} required /></Field><p className="notice" aria-live="polite">{difference}</p><Field name="reason" label="Reason (optional)" error={fields.reason}><textarea name="reason" maxLength={500} /></Field><p className="field-hint">This creates a permanent adjustment dated today, excluded from income and expenses. Correct it with another reconciliation.</p></>}</MutationForm>;
}
export function EntryForm({ options, entry, initialType = "EXPENSE", onSuccess }: { options: FinanceOptions; entry?: EntryView; initialType?: string; onSuccess?: (id: string) => void }) {
  const [type, setType] = useState(entry?.type ?? initialType);
  const [source, setSource] = useState(entry?.walletId ?? options.wallets.find(wallet => !wallet.archivedAt)?.id ?? "");
  const [destination, setDestination] = useState(entry?.destinationWalletId ?? "");
  const [amount, setAmount] = useState(entry ? formatCentavos(BigInt(entry.amountCentavos)) : "");
  const [merchant, setMerchant] = useState(entry?.merchant ?? "");
  const [categoryId, setCategoryId] = useState(entry?.categoryId ?? "");
  const categoryControl = useRef<HTMLSelectElement>(null);
  function resetEntry() {
    setMerchant(entry?.merchant ?? ""); setCategoryId(entry?.categoryId ?? "");
    setAmount(entry ? formatCentavos(BigInt(entry.amountCentavos)) : "");
  }
  const wallets = options.wallets.filter(wallet => !wallet.archivedAt || wallet.id === entry?.walletId || wallet.id === entry?.destinationWalletId);
  const categories = options.categories.filter(category => category.isIncome === (type === "INCOME") && (!category.archivedAt || category.id === entry?.categoryId));
  if (!wallets.some(wallet => !wallet.archivedAt)) return <p className="notice">Create or restore a wallet on the <Link className="text-link" href="/app/wallets">Wallets page</Link> first.</p>;
  return <MutationForm action={entry ? "transaction.update" : "transaction.create"} initial={entry ? { id: entry.id, version: entry.version } : {}} onSuccess={onSuccess} onReset={resetEntry} submitLabel={entry ? "Save transaction" : type === "TRANSFER" ? "Confirm transfer" : type === "INCOME" ? "Record income" : "Record expense"} confirm={type === "TRANSFER"}>{fields => <>
    <Field name="type" label="Transaction type"><select name="type" value={type} onChange={event => { setType(event.target.value); setCategoryId(""); }} disabled={!!entry}><option value="EXPENSE">Expense</option><option value="INCOME">Income</option><option value="TRANSFER">Transfer</option></select>{entry && <input type="hidden" name="type" value={entry.type} />}</Field>
    <Field name="amount" label="Amount (PHP)" error={fields.amount}><input name="amount" inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} required placeholder="0.00" /></Field>
    <Field name="walletId" label={type === "INCOME" ? "Destination wallet" : "Source wallet"} error={fields.walletId}><select name="walletId" value={source} onChange={event => setSource(event.target.value)} required><option value="">Choose a wallet</option>{wallets.map(wallet => <option value={wallet.id} key={wallet.id}>{wallet.name}{wallet.archivedAt ? " (archived)" : ""}</option>)}</select></Field>
    {type === "TRANSFER" ? <><Field name="destinationWalletId" label="Destination wallet" error={fields.destinationWalletId}><select name="destinationWalletId" value={destination} onChange={event => setDestination(event.target.value)} required><option value="">Choose a destination</option>{wallets.filter(wallet => wallet.id !== source).map(wallet => <option value={wallet.id} key={wallet.id}>{wallet.name}{wallet.archivedAt ? " (archived)" : ""}</option>)}</select></Field><p className="notice">Move {options.hideBalances ? "the entered amount" : `₱${amount || "0.00"}`} from {wallets.find(wallet => wallet.id === source)?.name ?? "your source"} to {wallets.find(wallet => wallet.id === destination)?.name ?? "your destination"}. Total tracked funds stay unchanged. This is not income or an expense.</p></> : <Field name="categoryId" label="Category" error={fields.categoryId}><select ref={categoryControl} name="categoryId" key={type} value={categoryId} onChange={event => setCategoryId(event.target.value)} required><option value="">Choose a category</option>{categories.map(category => <option value={category.id} key={category.id}>{category.name}{category.archivedAt ? " (archived)" : ""}</option>)}</select></Field>}
    <Field name="occurredAt" label="Date" error={fields.occurredAt}><input name="occurredAt" type="date" defaultValue={entry?.occurredAt ?? options.today} max={options.today} required /></Field>
    <Field name="merchant" label={type === "INCOME" ? "Source (optional)" : "Merchant or description (optional)"} error={fields.merchant}><input name="merchant" value={merchant} onChange={event => setMerchant(event.target.value)} maxLength={120} /></Field>
    {!entry && type === "EXPENSE" && <CategorySuggestionControl key={JSON.stringify([merchant, categoryId])} merchant={merchant} categories={categories} onApply={id => { setCategoryId(id); categoryControl.current?.focus(); }} />}
    <Field name="note" label="Note (optional)" error={fields.note}><textarea name="note" defaultValue={entry?.note} maxLength={500} /></Field>
    <p className="field-hint">Amounts must be positive. Saves and backdated edits cannot leave a wallet below zero at any recorded day’s close.</p>
  </>}</MutationForm>;
}
export function QuickEntry({ options, type = "EXPENSE", label }: { options: FinanceOptions; type?: string; label?: string }) {
  return <FinanceDialog title={type === "TRANSFER" ? "Transfer between wallets" : type === "INCOME" ? "Add income" : "Add expense"} trigger={label ?? (type === "TRANSFER" ? "Transfer" : type === "INCOME" ? "Add income" : "Add expense")} secondary={type !== "EXPENSE"}>{close => <EntryForm options={options} initialType={type} onSuccess={close} />}</FinanceDialog>;
}
export function DeleteEntry({ entry }: { entry: EntryView }) {
  const router = useRouter();
  return <FinanceDialog title="Remove transaction" trigger="Remove transaction" secondary>{() => <MutationForm action="transaction.delete" initial={{ id: entry.id, version: entry.version }} onSuccess={() => { router.replace("/app/transactions"); router.refresh(); }} submitLabel="Remove transaction" confirm>{() => <p className="muted">This record’s effect will be removed from balances and ordinary reports. The original and its audit history stay stored. For a transfer, both wallets change together. Removal fails if later spending would become unfunded.</p>}</MutationForm>}</FinanceDialog>;
}
export function CategoryForm({ category, onSuccess }: { category?: FinanceOptions["categories"][number]; onSuccess?: (id: string) => void }) {
  return <MutationForm action={category ? "category.update" : "category.create"} initial={category ? { id: category.id, version: category.version } : {}} onSuccess={onSuccess} submitLabel={category ? "Save category" : "Create category"}>{fields => <><Field name="name" label="Category name" error={fields.name}><input name="name" defaultValue={category?.name} maxLength={80} required /></Field><Field name="isIncome" label="Category type"><select name="isIncome" defaultValue={String(category?.isIncome ?? false)} disabled={!!category}><option value="false">Expense</option><option value="true">Income</option></select>{category && <input type="hidden" name="isIncome" value={String(category.isIncome)} />}</Field><div className="form-columns"><Field name="icon" label="Category icon"><select name="icon" defaultValue={category?.icon ?? "tag"}>{icons.map(icon => <option key={icon}>{icon}</option>)}</select></Field><Field name="color" label="Category color"><select name="color" defaultValue={category?.color ?? "green"}>{colors.map(color => <option key={color}>{color}</option>)}</select></Field></div></>}</MutationForm>;
}

export function WalletCreateButton() { return <FinanceDialog title="Create wallet" trigger="Add wallet">{close => <WalletForm onSuccess={close} />}</FinanceDialog>; }
export function WalletEditButton({ wallet, hideBalances }: { wallet: WalletView; hideBalances?: boolean }) { return <FinanceDialog title="Edit wallet" trigger="Edit wallet" secondary>{close => <WalletForm wallet={wallet} hideBalances={hideBalances} onSuccess={close} />}</FinanceDialog>; }
export function ReconcileButton({ wallet, hideBalances }: { wallet: WalletView; hideBalances?: boolean }) { return <FinanceDialog title="Reconcile balance" trigger="Reconcile balance" secondary>{close => <ReconcileForm wallet={wallet} hideBalances={hideBalances} onSuccess={close} />}</FinanceDialog>; }
export function CategoryCreateButton() { return <FinanceDialog title="Create category" trigger="Add category">{close => <CategoryForm onSuccess={close} />}</FinanceDialog>; }
export function CategoryActions({ category }: { category: FinanceOptions["categories"][number] }) {
  return <div className="finance-actions"><FinanceDialog title="Edit category" trigger="Edit category" secondary>{close => <CategoryForm category={category} onSuccess={close} />}</FinanceDialog><FinanceDialog title={category.archivedAt ? "Restore category" : "Archive category"} trigger={category.archivedAt ? "Restore category" : "Archive category"} secondary>{close => <MutationForm action={category.archivedAt ? "category.restore" : "category.archive"} initial={{ id: category.id, version: category.version }} onSuccess={close} confirm>{() => <p>Historical transactions keep their category. Archived categories are removed from new-transaction selection.</p>}</MutationForm>}</FinanceDialog></div>;
}
