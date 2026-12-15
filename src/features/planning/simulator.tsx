"use client";
import { useRef, useState } from "react";
import { Calculator, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatPeso, formatCentavos } from "@/lib/money";
import { GoalCreateButton } from "@/features/targets/forms";
import type { PlanningWallet, SimulationResult } from "./domain";

const explanations: Record<string, { title: string; text: string }> = {
  FITS: { title: "Fits within currently available funds", text: "This wallet can cover the price without using its funded reservations. Check the remaining daily guide and any unfunded obligations before deciding." },
  REDUCES_FLEXIBILITY: { title: "Possible, with less spending flexibility", text: "This price is more than one day’s current guide. Your wallet can cover it without touching protected funds, but less remains for the rest of your cycle." },
  USES_RESERVED: { title: "Would require reserved funds", text: "The wallet’s balance covers the price, but its unreserved funds do not. Review and explicitly release reservation funding before recording a purchase." },
  EXCEEDS_BALANCE: { title: "Exceeds this wallet’s tracked balance", text: "The selected wallet cannot cover this purchase from its recorded funds. Other wallets and expected income are not automatically available here." },
};
export function PurchaseSimulator({ wallets, today, hideBalances = false }: { wallets: PlanningWallet[]; today: string; hideBalances?: boolean }) {
  const [result, setResult] = useState<SimulationResult | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const lock = useRef(false); const feedback = useRef<HTMLDivElement>(null);
  const active = wallets.filter(wallet => !wallet.archivedAt);
  const money = (value: string | null) => value === null ? "Not available" : hideBalances ? "••••••" : formatPeso(BigInt(value));
  async function simulate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (lock.current) return;
    const input = Object.fromEntries(new FormData(event.currentTarget));
    lock.current = true; setBusy(true); setError(""); setResult(null);
    try {
      const response = await fetch("/api/planning/simulate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
      const data = await response.json();
      if (!response.ok) setError(data.error || "We couldn't calculate this purchase. Try again."); else setResult(data);
      feedback.current?.focus();
    } catch { setError("We couldn't load current balances. Your inputs are kept; please try again."); }
    finally { lock.current = false; setBusy(false); }
  }
  return <div className="planning-simulator-grid"><Card className="settings-card"><Calculator size={26} /><h2 className="account-card-title">Try a purchase</h2><p className="muted">Explore the effect before spending. This simulation never records an expense.</p>{!active.length ? <p className="notice">Create or restore a wallet first.</p> : <form className="finance-form" onSubmit={simulate} onChange={() => { setResult(null); setError(""); }}><fieldset className="form-fields" disabled={busy}><label className="field">Item name<input name="name" maxLength={80} placeholder="A new pair of shoes" required /></label><label className="field">Item price (PHP)<input name="price" inputMode="decimal" placeholder="0.00" required /></label><label className="field">Source wallet<select name="walletId" required>{active.map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}</select></label><label className="field">Purchase date (optional)<input name="purchaseDate" type="date" min={today} defaultValue={today} /></label><p className="field-hint">A future date assumes today’s balances and reservations stay unchanged. It does not forecast income or spending.</p><Button disabled={busy} type="submit">{busy && <LoaderCircle size={16} className="loading-spin" />}{busy ? "Calculating…" : "Check this purchase"}</Button></fieldset></form>}</Card>
    <Card className="settings-card"><div ref={feedback} tabIndex={-1} aria-live="polite">{error && <p role="alert" className="form-error">{error}</p>}{result ? <><p className="eyebrow">{result.name} · {result.purchaseDate}</p><h2 className="account-card-title">{explanations[result.outcome].title}</h2><p className={result.shortfall ? "form-error" : "notice"}>{explanations[result.outcome].text}</p><dl className="planning-breakdown">{[
      ["Current wallet balance", result.walletBalanceCentavos], ["Funded reservations in this wallet", result.walletReservedCentavos], ["Currently available in this wallet", result.walletAvailableCentavos], ["Wallet balance after purchase", result.walletAfterCentavos], ["After purchase and reservations", result.availableAfterCentavos], ["Current cycle available funds", result.cycleAvailableCentavos], ["Cycle funds after purchase and reservations", result.cycleAvailableAfterCentavos], ["Current daily guide", result.currentDailyCentavos], ["Revised daily guide on purchase date", result.revisedDailyCentavos],
    ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd className="money">{money(value)}</dd></div>)}</dl><p>{result.canCover ? "The tracked wallet balance covers the price." : "The tracked wallet balance does not cover the price."} {result.shortfall ? "An unreserved-funds shortfall would remain." : "No unreserved-funds shortfall is shown."}</p>{!result.affectsCycle && <p className="notice">This wallet is outside the current cycle, or no cycle is open. Its purchase does not change that cycle’s funds.</p>}{result.revisedDailyCentavos === null && <p className="field-hint">A revised daily guide requires an eligible wallet and a purchase date within an active cycle. Create, edit, or restart a cycle on Make My Money Last.</p>}<p className="field-hint">Simulation only. Your records have not changed. Recheck before purchasing; balances can change in another tab.</p></> : !error && <><h2 className="account-card-title">A little clarity before you buy.</h2><p className="muted">Your current balance, protected money, and revised daily guide will appear here.</p></>}</div><div className="planning-goal-action"><GoalCreateButton label="Create a savings goal" initialName={result?.name} initialTarget={result ? formatCentavos(BigInt(result.walletBalanceCentavos) - BigInt(result.walletAfterCentavos)) : undefined} /><p className="field-hint">Choose a target first. A goal is created only when you submit its form; this simulation allocates no money.</p></div></Card></div>;
}
