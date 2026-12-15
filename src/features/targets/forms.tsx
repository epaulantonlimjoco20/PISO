"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FinanceDialog, MutationForm } from "@/features/finance/forms";
import { formatCentavos, formatPeso } from "@/lib/money";
import type { PlanningWallet } from "@/features/planning/domain";
import { thresholdOptions, nextBudgetPeriod, type CategoryBudgetView, type GoalView } from "./domain";

type CategoryChoice = { id: string; name: string; archivedAt: string | null };
const field = (label: string, name: string, error: string | undefined, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => <label className="field"><span>{label}</span><input name={name} aria-invalid={!!error} {...props} />{error && <span className="field-error">{error}</span>}</label>;
export const thresholdLabel = (threshold: number) => threshold === 101 ? "Budget exceeded" : `${threshold}% used`;
export function CategoryBudgetForm({ categories, today, budget, onSuccess }: { categories: CategoryChoice[]; today: string; budget?: CategoryBudgetView; onSuccess?: () => void }) {
  const [frequency, setFrequency] = useState(budget?.frequency ?? "MONTHLY");
  const available = categories.filter(category => !category.archivedAt || category.id === budget?.categoryId);
  if (!available.length) return <p className="notice">Create an expense category on Categories first.</p>;
  return <MutationForm endpoint="/api/targets" action={budget ? "budget.update" : "budget.create"} initial={budget ? { id: budget.id, version: budget.version } : {}} submitLabel={budget ? "Save budget" : "Create category budget"} onSuccess={onSuccess}>{fields => <>
    {field("Budget name", "name", fields.name, { defaultValue: budget?.name, maxLength: 80, required: true, placeholder: "Food this month" })}
    <label className="field">Expense category<select name="categoryId" defaultValue={budget?.categoryId} required>{available.map(row => <option key={row.id} value={row.id}>{row.name}{row.archivedAt ? " (archived)" : ""}</option>)}</select></label>
    <label className="field">Budget period<select name="frequency" value={frequency} onChange={event => setFrequency(event.target.value as CategoryBudgetView["frequency"])}><option value="MONTHLY">Monthly · calendar month</option><option value="WEEKLY">Weekly · seven days</option><option value="CUSTOM">Custom dates</option></select></label>
    <div className="form-columns">{field(frequency === "MONTHLY" ? "Date in the budget month" : "Budget start date", "startDate", fields.startDate, { type: "date", defaultValue: budget?.startDate ?? today, required: true })}{frequency === "CUSTOM" && field("Budget end date", "endDate", fields.endDate, { type: "date", defaultValue: budget?.endDate ?? today, required: true })}</div>
    {field("Spending limit (PHP)", "limit", fields.limit, { inputMode: "decimal", defaultValue: budget ? formatCentavos(BigInt(budget.limitCentavos)) : "", placeholder: "3000.00", required: true })}
    <fieldset className="planning-wallet-choices"><legend>In-app warning thresholds</legend>{thresholdOptions.map(threshold => <label className="choice" key={threshold}><input type="checkbox" name="thresholds" value={threshold} defaultChecked={budget ? budget.thresholds.includes(threshold) : true} />{thresholdLabel(threshold)}</label>)}</fieldset>
    <label className="choice"><input type="checkbox" name="notificationsEnabled" defaultChecked={budget?.notificationsEnabled ?? true} />Show in-app warnings for this budget</label>
    <p className="field-hint">Account-wide budget notification preferences in Settings also apply. Limits do not reserve money or block expenses. Monthly periods use the first through last day of the chosen month; weekly periods start on the selected date. Renew explicitly for the next period.</p>
  </>}</MutationForm>;
}
export function CategoryBudgetActions({ categories, today, budget }: { categories: CategoryChoice[]; today: string; budget?: CategoryBudgetView }) {
  if (!budget) return <FinanceDialog title="Set a category spending limit" trigger="Add category budget">{close => <CategoryBudgetForm categories={categories} today={today} onSuccess={close} />}</FinanceDialog>;
  const period = nextBudgetPeriod(budget);
  return <div className="finance-actions">{!budget.archivedAt && <><FinanceDialog title="Edit category budget" trigger="Edit budget" secondary>{close => <CategoryBudgetForm categories={categories} today={today} budget={budget} onSuccess={close} />}</FinanceDialog><FinanceDialog title="Start the next budget period" trigger="Next period" secondary>{close => <MutationForm endpoint="/api/targets" action="budget.renew" initial={{ id: budget.id, version: budget.version }} submitLabel="Create next period" onSuccess={close} confirm>{() => <p>Create a separate period for {period.startDate} to {period.endDate} with the same limit and warnings. Previous records remain available; no spending or funding is copied.</p>}</MutationForm>}</FinanceDialog></>}
    <FinanceDialog title={budget.archivedAt ? "Restore budget" : "Archive budget"} trigger={budget.archivedAt ? "Restore budget" : "Archive budget"} secondary>{close => <MutationForm endpoint="/api/targets" action={budget.archivedAt ? "budget.restore" : "budget.archive"} initial={{ id: budget.id, version: budget.version }} submitLabel={budget.archivedAt ? "Restore budget" : "Archive budget"} onSuccess={close} confirm>{() => <p>Spending records remain unchanged. Archived budgets stay available in history and stop generating warnings.</p>}</MutationForm>}</FinanceDialog></div>;
}
export function GoalForm({ goal, initialName = "", initialTarget = "", onSuccess }: { goal?: GoalView; initialName?: string; initialTarget?: string; onSuccess?: (id: string) => void }) {
  return <MutationForm endpoint="/api/targets" action={goal ? "goal.update" : "goal.create"} initial={goal ? { id: goal.id, version: goal.version } : {}} submitLabel={goal ? "Save goal" : "Create savings goal"} onSuccess={onSuccess}>{fields => <>
    {field("Goal name", "name", fields.name, { defaultValue: goal?.name ?? initialName, maxLength: 80, placeholder: "Emergency fund, tuition, laptop…", required: true })}
    {field("Target amount (PHP)", "target", fields.target, { defaultValue: goal ? formatCentavos(BigInt(goal.targetCentavos)) : initialTarget, inputMode: "decimal", required: true, placeholder: "10000.00" })}
    {field("Target date (optional)", "targetDate", fields.targetDate, { type: "date", defaultValue: goal?.targetDate ?? "" })}
    <label className="field">Contribution frequency<select name="cadence" defaultValue={goal?.cadence ?? "MONTHLY"}><option value="MONTHLY">Monthly</option><option value="WEEKLY">Weekly</option></select></label>
    <p className="field-hint">Creating or editing a goal does not allocate money. Contributions reserve funds already held in your wallets. Suggested contributions are plans, not received income or automatic transfers.</p>
  </>}</MutationForm>;
}
export function GoalCreateButton({ initialName, initialTarget, label = "Add savings goal" }: { initialName?: string; initialTarget?: string; label?: string }) {
  const router = useRouter();
  return <FinanceDialog title="Create a savings goal" trigger={label}>{close => <GoalForm initialName={initialName} initialTarget={initialTarget} onSuccess={id => { close(); router.push(`/app/savings/${id}`); }} />}</FinanceDialog>;
}
export function GoalActions({ goal, canComplete }: { goal: GoalView; canComplete: boolean }) {
  return <div className="finance-actions">{!goal.archivedAt && <><FinanceDialog title="Edit savings goal" trigger="Edit goal" secondary>{close => <GoalForm goal={goal} onSuccess={close} />}</FinanceDialog>{!goal.completedAt && canComplete && <FinanceDialog title="Complete savings goal" trigger="Mark completed" secondary>{close => <MutationForm endpoint="/api/targets" action="goal.complete" initial={{ id: goal.id, version: goal.version }} submitLabel="Mark completed" onSuccess={close} confirm>{() => <p>Your target is fully funded. Completing it keeps money protected. Withdraw allocations before spending; a withdrawal reopens the goal.</p>}</MutationForm>}</FinanceDialog>}</>}
    <FinanceDialog title={goal.archivedAt ? "Restore savings goal" : "Archive savings goal"} trigger={goal.archivedAt ? "Restore goal" : "Archive goal"} secondary>{close => <MutationForm endpoint="/api/targets" action={goal.archivedAt ? "goal.restore" : "goal.archive"} initial={{ id: goal.id, version: goal.version }} submitLabel={goal.archivedAt ? "Restore goal" : "Archive goal"} onSuccess={close} confirm>{() => <p>Withdraw all allocations before archiving. The goal and contribution history are preserved; funds are never silently released.</p>}</MutationForm>}</FinanceDialog></div>;
}
export function AllocationForm({ goal, wallets, withdraw = false, onSuccess, hideBalances = false }: { goal: GoalView; wallets: Array<PlanningWallet & { availableCentavos?: string; allocatedCentavos?: string }>; withdraw?: boolean; onSuccess?: () => void; hideBalances?: boolean }) {
  const choices = wallets.filter(wallet => !wallet.archivedAt && (!withdraw || BigInt(wallet.allocatedCentavos ?? "0") > 0n));
  const [walletId, setWalletId] = useState(choices[0]?.id ?? ""); const wallet = choices.find(row => row.id === walletId);
  if (!choices.length) return <p className="notice">{withdraw ? "No allocations are available to withdraw." : "Create or restore a wallet first."}</p>;
  return <MutationForm endpoint="/api/targets" action={withdraw ? "goal.withdraw" : "goal.allocate"} initial={{ id: goal.id, version: goal.version }} submitLabel={withdraw ? "Withdraw allocation" : "Allocate to goal"} onSuccess={onSuccess} confirm>{fields => <>
    <label className="field">{withdraw ? "Allocation wallet" : "Funding wallet"}<select name="walletId" value={walletId} onChange={event => setWalletId(event.target.value)}>{choices.map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}</select></label>
    {wallet && <p className="notice">{withdraw ? "Allocated in this wallet" : "Unreserved wallet funds"}: <strong className="money">{hideBalances ? "••••••" : formatPeso(BigInt((withdraw ? wallet.allocatedCentavos : wallet.availableCentavos) ?? "0"))}</strong></p>}
    {field("Allocation amount (PHP)", "amount", fields.amount, { inputMode: "decimal", placeholder: "0.00", required: true })}
    <p className="field-hint">{withdraw ? "This releases protection for spending. It does not move or debit money. Withdrawing from a completed goal reopens it." : "This reserves existing funds once. Wallet balances stay unchanged, and the daily guide deducts this reservation once."}</p>
  </>}</MutationForm>;
}
export function AllocationActions({ goal, wallets, hideBalances = false }: { goal: GoalView; wallets: Array<PlanningWallet & { availableCentavos: string; allocatedCentavos: string }>; hideBalances?: boolean }) {
  if (goal.archivedAt) return null;
  return <div className="finance-actions">{!goal.completedAt && <FinanceDialog title="Allocate existing wallet funds" trigger="Add allocation">{close => <AllocationForm goal={goal} wallets={wallets} hideBalances={hideBalances} onSuccess={close} />}</FinanceDialog>}<FinanceDialog title="Withdraw a savings allocation" trigger="Withdraw allocation" secondary>{close => <AllocationForm goal={goal} wallets={wallets} withdraw hideBalances={hideBalances} onSuccess={close} />}</FinanceDialog></div>;
}
export function DismissWarning({ id }: { id: string }) { return <MutationForm endpoint="/api/targets" action="warning.dismiss" initial={{ id }} submitLabel="Dismiss warning">{() => null}</MutationForm>; }
