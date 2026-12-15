"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { SummaryCards } from "@/components/dashboard/summary-cards";
import { TransactionList } from "@/components/transactions/transaction-list";
import { divideCentavos, formatCentavos } from "@/lib/money";
import { budgetGuide, simulatePurchase, validateSimulation, type SimulationResult } from "@/features/planning/domain";
import { usePreview } from "./context";
import { EXAMPLE_TODAY } from "./model";

function Heading({ title, description }: { title: string; description: string }) {
  return <div className="page-heading"><div><p className="eyebrow">YOUR MONEY · INTERACTIVE DEMO</p><h1>{title}<span>.</span></h1><p className="muted">{description}</p></div></div>;
}

function DemoForm({ children, submit, onSave, initial, onEdit }: { children: ReactNode; submit: string; onSave: (data: FormData) => void; initial?: string; onEdit?: () => void }) {
  const [error, setError] = useState(""), [message, setMessage] = useState("");
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    try { onSave(new FormData(event.currentTarget)); setMessage("Updated in this demo."); }
    catch (e) { setError(e instanceof Error ? e.message : "Check your entries."); }
  }
  return <form className="demo-form" onSubmit={save} onChange={() => { setMessage(""); setError(""); onEdit?.(); }}><div className="form-fields">{initial && <p className="field-hint">{initial}</p>}{children}<Button type="submit">{submit}</Button>{error && <p role="alert" className="form-error">{error}</p>}<p role="status">{message}</p></div></form>;
}
const text = (data: FormData, key: string) => String(data.get(key) ?? "");
function Amount({ label = "Amount (PHP)", value }: { label?: string; value?: string }) { return <label className="field">{label}<input name="amount" inputMode="decimal" placeholder="0.00" defaultValue={value} required /></label>; }
function Name({ label = "Name" }: { label?: string }) { return <label className="field">{label}<input name="name" maxLength={80} required /></label>; }
function WalletSelect() {
  const { wallets } = usePreview();
  return <label className="field">Source wallet<select name="wallet" defaultValue="BPI">{wallets.filter(w => w.spendable).map(w => <option key={w.name}>{w.name}</option>)}</select></label>;
}

export function PreviewBudgets() {
  const { state, budgets, days, update, money, totals } = usePreview();
  const categories = [...new Set([...state.transactions.filter(t => t.type === "expense").map(t => t.category), ...budgets.map(b => b.name)])];
  return <><Heading title="Make your money last" description="Adjust your cycle and category limits. June 15, 2026 is the fixed example day." /><SummaryCards /><div className="demo-two-columns"><Card><CardHeader title="Your spending cycle" description="Today is included; expected income is excluded." /><DemoForm submit="Update cycle" onSave={data => update({ type: "cycle", endDate: text(data, "endDate") })}><label className="field">Cycle end date<input type="date" name="endDate" min={EXAMPLE_TODAY} defaultValue={state.endDate} required /></label><p className="field-hint">{days} days in this sample cycle. Protected bills and savings are deducted before calculating your daily guide.</p></DemoForm><Link className="text-link" href="/preview/affordability">Try a purchase →</Link></Card><Card><CardHeader title="Set a category limit" description="Limits track spending; they do not reserve money." /><DemoForm submit="Save category limit" onSave={data => update({ type: "budget", name: text(data, "name"), amount: text(data, "amount") })}><label className="field">Category<select name="name">{categories.map(c => <option key={c}>{c}</option>)}</select></label><Amount label="Limit (PHP)" /></DemoForm></Card></div><div className="demo-card-grid">{budgets.map(b => <BudgetCard key={b.name} budget={b} />)}</div><p className="notice">Paid bills and sample expenses count toward their categories. Money set aside for <Link href="/preview/bills">bills</Link> and <Link href="/preview/savings">savings</Link> stays protected separately. Total available: {money(totals.available)}.</p></>;
}
function BudgetCard({ budget: b }: { budget: ReturnType<typeof usePreview>["budgets"][number] }) {
  const { money, hidden, update } = usePreview();
  const percent = Number(b.spent * 100n / b.limit), left = b.limit - b.spent;
  return <Card><CardHeader title={b.name} description={left < 0n ? "Over the category limit" : "June 2026 · Within the limit"} /><Progress value={hidden ? 0 : percent} label={`${b.name} budget utilization`} tone={percent >= 90 ? "coral" : b.tone} /><dl className="planning-breakdown"><div><dt>Spent</dt><dd>{money(b.spent)}</dd></div><div><dt>Limit</dt><dd>{money(b.limit)}</dd></div><div><dt>{left < 0n ? "Over by" : "Remaining"}</dt><dd>{money(left < 0n ? -left : left)}</dd></div></dl><details><summary>Edit limit</summary><DemoForm key={`${b.limit}-${hidden}`} submit="Update limit" onSave={data => update({ type: "budget", name: b.name, amount: text(data, "amount") })}><Amount label={`${b.name} limit (PHP)`} value={hidden ? undefined : formatCentavos(b.limit)} /></DemoForm></details></Card>;
}

export function PreviewSavings() {
  const { state, money, hidden, update } = usePreview();
  return <><Heading title="Something to look forward to" description="Create a goal and set aside sample funds without changing your wallet balance." /><div className="demo-two-columns"><div className="demo-stack">{state.goals.map(g => <Card key={g.id}><CardHeader title={g.label} description={`${g.wallet} · ${g.allocated === g.target ? "Target reached" : "Saving toward your target"}`} /><p className="demo-amount">{money(g.allocated)} <small className="muted">of {money(g.target)}</small></p><Progress value={hidden ? 0 : Number(g.allocated * 100n / g.target)} label={`${g.label} savings progress`} tone="lime" /><p className="field-hint">Remaining target: {money(g.target - g.allocated)}. Allocations protect existing money; they do not add income.</p><DemoForm submit="Update allocation" onSave={data => update({ type: "allocate", id: g.id, amount: text(data, "amount"), withdraw: text(data, "direction") === "release" })}><label className="field">Action<select name="direction"><option value="add">Set money aside</option><option value="release">Release money to spending</option></select></label><Amount /></DemoForm></Card>)}</div><Card><CardHeader title="Create a savings goal" description="Choose a target first. Add funds when you are ready." /><DemoForm submit="Create goal" onSave={data => update({ type: "goal", id: crypto.randomUUID(), name: text(data, "name"), amount: text(data, "amount"), wallet: text(data, "wallet") })}><Name label="Goal name" /><Amount label="Target (PHP)" /><WalletSelect /></DemoForm></Card></div></>;
}

export function PreviewBills() {
  const { state, money, update } = usePreview();
  const [filter, setFilter] = useState("upcoming");
  const bills = state.bills.filter(b => filter === "all" || b.paid === (filter === "paid")).toSorted((a, b) => a.dueDate.localeCompare(b.dueDate));
  return <><Heading title="Stay ahead of your bills" description="Reserve sample money, then confirm a payment to record its expense once." /><div className="demo-two-columns"><div className="demo-stack"><label className="field">Show bills<select value={filter} onChange={e => setFilter(e.target.value)}><option value="upcoming">Upcoming</option><option value="paid">Paid</option><option value="all">All bills</option></select></label>{!bills.length && <Card><p>No bills in this view.</p></Card>}{bills.map(b => <Card key={b.id}><CardHeader title={b.name} description={`Due ${b.dueDate} · ${b.wallet}`} action={<span className="badge">{b.paid ? "Paid" : "Funds protected"}</span>} /><p className="demo-amount">{money(b.amount)}</p>{b.paid ? <p className="notice">Paid on the example day. See this expense in <Link href="/preview/transactions">Transactions</Link>.</p> : <details><summary>Mark as paid</summary><DemoForm submit={`Confirm payment for ${b.name}`} initial={`Record this sample expense from ${b.wallet} on June 15, 2026 and consume its reservation.`} onSave={() => update({ type: "pay", id: b.id })}><p>Confirm payment of {money(b.amount)}? Your tracked wallet balance will decrease by this amount.</p></DemoForm></details>}</Card>)}</div><Card><CardHeader title="Add an upcoming bill" description="This demo protects the full amount in your chosen wallet." /><DemoForm submit="Add bill" onSave={data => update({ type: "bill", id: crypto.randomUUID(), name: text(data, "name"), amount: text(data, "amount"), dueDate: text(data, "dueDate"), wallet: text(data, "wallet") })}><Name label="Bill name" /><Amount /><WalletSelect /><label className="field">Due date<input name="dueDate" type="date" min={EXAMPLE_TODAY} required /></label></DemoForm><p className="tiny-note">Try a single bill occurrence here. Recurring schedules are managed in the account app.</p></Card></div></>;
}

const outcomes: Record<string, string> = {
  FITS: "Fits within available funds",
  REDUCES_FLEXIBILITY: "Possible, with less spending flexibility",
  USES_RESERVED: "Would use protected money",
  EXCEEDS_BALANCE: "Exceeds this wallet’s balance",
};
export function PreviewAffordability() {
  const { state, wallets, reservedFor, money, totals } = usePreview();
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [resultState, setResultState] = useState(state);
  const planningWallets = wallets.map(w => ({ id: w.name, name: w.name, balanceCentavos: w.balance.toString(), includeInSpendable: w.spendable, archivedAt: null }));
  const reservations = wallets.map(w => ({ id: w.name, userId: "demo", walletId: w.name, name: "Demo protection", amountCentavos: reservedFor(w.name).toString(), fundedCentavos: reservedFor(w.name).toString(), dueDate: null, note: "", releasedAt: null, version: 0 }));
  const cycle = { id: "demo", userId: "demo", name: "Sample cycle", startDate: EXAMPLE_TODAY, endDate: state.endDate, walletIds: wallets.filter(w => w.spendable).map(w => w.name), closedAt: null, closingSnapshot: null, version: 0 };
  const guide = budgetGuide(cycle, planningWallets, reservations, EXAMPLE_TODAY);
  const show = (value: string | null) => value === null ? "Outside the cycle" : money(BigInt(value));
  return <><Heading title="Can I afford this?" description="See how a purchase would affect your sample wallet, protected funds, and daily spending." /><div className="demo-two-columns"><Card><CardHeader title="Try a purchase" description="Simulation only. This form does not spend or reserve money." /><DemoForm submit="Check this purchase" onEdit={() => setResult(null)} onSave={data => {
    const input = validateSimulation({ name: text(data, "name"), price: text(data, "amount"), walletId: text(data, "wallet"), purchaseDate: text(data, "purchaseDate") }, EXAMPLE_TODAY);
    setResult(simulatePurchase(input, planningWallets, reservations, cycle, EXAMPLE_TODAY)); setResultState(state);
  }}><Name label="Item name" /><Amount label="Price (PHP)" /><WalletSelect /><label className="field">Purchase date<input type="date" name="purchaseDate" min={EXAMPLE_TODAY} defaultValue={EXAMPLE_TODAY} required /></label><p className="field-hint">Future dates assume current balances stay unchanged. Expected income is excluded.</p></DemoForm></Card><Card><div aria-live="polite">{result && resultState === state ? <><CardHeader title={outcomes[result.outcome]} description={`${result.name} · ${result.purchaseDate}`} /><dl className="planning-breakdown">{[["Wallet balance", result.walletBalanceCentavos], ["Protected in this wallet", result.walletReservedCentavos], ["Available in this wallet", result.walletAvailableCentavos], ["Wallet after purchase", result.walletAfterCentavos], ["Unreserved funds after purchase", result.availableAfterCentavos], ["Daily guide before purchase", result.currentDailyCentavos], ["Daily guide after purchase", result.revisedDailyCentavos]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{show(value)}</dd></div>)}</dl><p className={result.shortfall ? "form-error" : "notice"}>{result.shortfall ? "This purchase would leave a shortfall. Review your protected money first." : "The price is covered by unreserved funds. Review your remaining daily guide before deciding."}</p></> : <><CardHeader title="A little clarity before you buy" /><p className="muted">Available across eligible wallets: {money(totals.available)}.</p><p className="demo-amount">{show(guide.dailyCentavos)} <small>/ day</small></p><p>Enter an item to compare its price against one wallet’s available funds.</p></>}</div><Link className="text-link" href="/preview/savings">Save toward a purchase →</Link></Card></div></>;
}

export function PreviewInsights() {
  const { state, wallets, money, hidden } = usePreview();
  const [wallet, setWallet] = useState(""), [period, setPeriod] = useState("month");
  const start = period === "week" ? "2026-06-09" : "2026-06-01";
  const transactions = state.transactions.filter(t => (!wallet || t.wallet === wallet) && t.date >= start && t.date <= EXAMPLE_TODAY);
  const income = transactions.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0n);
  const expenses = transactions.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0n);
  const categories = [...new Set(transactions.filter(t => t.type === "expense").map(t => t.category))].map(name => ({ name, amount: transactions.filter(t => t.type === "expense" && t.category === name).reduce((s, t) => s + t.amount, 0n) })).toSorted((a, b) => a.amount === b.amount ? 0 : a.amount > b.amount ? -1 : 1);
  return <><Heading title="See the bigger picture" description="Explore sample income and spending, including bill payments you try in this demo." /><Card><div className="demo-two-columns"><label className="field">Report period<select value={period} onChange={e => setPeriod(e.target.value)}><option value="month">June 1–15, 2026</option><option value="week">June 9–15, 2026</option></select></label><label className="field">Report wallet<select value={wallet} onChange={e => setWallet(e.target.value)}><option value="">All wallets</option>{wallets.map(w => <option key={w.name}>{w.name}</option>)}</select></label></div></Card><div className="demo-card-grid demo-report-totals">{[["Income", income], ["Expenses", expenses], ["Net cash flow", income - expenses]].map(([label, value]) => <Card key={String(label)}><CardHeader title={String(label)} /><p className="demo-amount">{money(value as bigint)}</p></Card>)}</div><div className="demo-two-columns"><Card><CardHeader title="Spending by category" description="Gross sample expenses in the selected period and wallet." />{categories.length ? categories.map(c => <div className="budget-row" key={c.name}><div className="budget-row-top"><strong>{c.name}</strong><span>{money(c.amount)}</span></div><Progress value={hidden || !expenses ? 0 : Number(c.amount * 100n / expenses)} label={`${c.name} share of expenses`} /><p className="muted">{hidden ? "Hidden" : `${Number(c.amount * 100n / expenses)}% of expenses`}</p></div>) : <p>No expenses in this view.</p>}</Card><Card><CardHeader title="Your selected activity" description={`${transactions.length} sample records · Average daily expense ${money(divideCentavos(expenses, period === "week" ? 7 : 15))}`} /><TransactionList items={transactions} /></Card></div></>;
}

export function DemoReset() {
  const { reset } = usePreview();
  const [done, setDone] = useState(false);
  return <><Button variant="secondary" onClick={() => { reset(); setDone(true); }}>Reset demo data</Button>{done && <p role="status">Sample records restored.</p>}</>;
}
