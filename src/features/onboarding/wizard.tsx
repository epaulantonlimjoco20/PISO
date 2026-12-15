"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, LoaderCircle, Wallet, Sprout } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Logo } from "@/components/layout/logo";
import { LogoutButton } from "@/components/auth/logout-button";
import { formatPeso, parseCentavos } from "@/lib/money";
import { frequencies, priorityOptions, walletTypes, validateSetup, localToday, type Draft, type SetupData } from "./domain";

const titles = ["Welcome to PISO!", "Where do you keep your money?", "When does your money come in?", "What matters most to you?", "Want to plan your spending?", "You’re all set!"];
const steps = ["Welcome", "Your wallet", "Income routine", "Priorities", "Optional plans", "Ready to go"];

export function OnboardingWizard({ displayName, initial, editing, timezone = "Asia/Manila", verified = false, walletLocked = false }: { displayName: string; initial: Draft; editing: boolean; timezone?: string; verified?: boolean; walletLocked?: boolean }) {
  const [data, setData] = useState<SetupData>(initial.payload);
  const [step, setStep] = useState(initial.step);
  const [version, setVersion] = useState(initial.version);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [sessionExpired, setSessionExpired] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [saved, setSaved] = useState(false);
  const lock = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  useEffect(() => { heading.current?.focus(); }, [step]);
  function change<K extends keyof SetupData>(key: K, value: SetupData[K]) { setData(previous => ({ ...previous, [key]: value })); setSaved(false); }
  function showFields(errors: Record<string, string>) {
    setFields(errors);
    const groups = [["walletName", "walletType", "openingBalance"], ["frequency", "nextExpectedDate", "expectedAmount", "firstPayday", "secondPayday"], ["priorities"], ["periodStart", "periodEnd", "nextIncomeDate", "expenseName", "expenseAmount", "goalName", "goalAmount"]];
    const group = groups.findIndex(keys => keys.some(key => errors[key]));
    if (group >= 0) setStep(group + 1);
  }
  async function save(next: number, finish = false, payload = data, back = false) {
    if (lock.current) return;
    const validation = validateSetup(payload, finish ? 4 : back ? -1 : Math.max(0, next - 1), localToday(new Date(), timezone));
    setFields(validation.fields); setError("");
    if (Object.keys(validation.fields).length) { showFields(validation.fields); setError("Please check the highlighted details before continuing."); feedback.current?.focus(); return; }
    lock.current = true; setBusy(true);
    try {
      const response = await fetch("/api/onboarding", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ payload, version, step: next, finish, back }) });
      const result = await response.json();
      if (!response.ok) {
        showFields(result.fields || {}); setError(result.error || "Your setup couldn’t be saved. Try again."); setSessionExpired(response.status === 401); setConflict(response.status === 409); feedback.current?.focus();
      } else { setData(result.draft.payload); setVersion(result.draft.version); setStep(result.draft.step); setSaved(true); }
    } catch { setError("We couldn’t save your setup. Check your connection and try again; your entries are still here."); }
    finally { lock.current = false; setBusy(false); }
  }
  function skip() {
    let payload = data;
    if (step === 2) payload = { ...data, frequency: "MANUAL", nextExpectedDate: "", expectedAmount: "" };
    if (step === 3) payload = { ...data, priorities: [] };
    if (step === 4) payload = { ...data, periodStart: "", periodEnd: "", nextIncomeDate: "", expenseName: "", expenseAmount: "", goalName: "", goalAmount: "" };
    void save(step + 1, step === 4, payload);
  }
  function field(key: Exclude<keyof SetupData, "priorities" | "walletType" | "frequency">, label: string, type = "text", hint?: string) {
    return <div className="field" key={key}><label htmlFor={key}>{label}</label><input id={key} name={key} type={type} value={data[key]} onChange={event => change(key, event.target.value)} inputMode={key.toLowerCase().includes("amount") || key === "openingBalance" ? "decimal" : undefined} maxLength={type === "text" ? 80 : undefined} min={type === "date" && ["nextExpectedDate", "nextIncomeDate"].includes(key) ? localToday(new Date(), timezone) : undefined} aria-invalid={!!fields[key]} aria-describedby={`${key}-help`} /><span id={`${key}-help`} className={fields[key] ? "field-error" : "field-hint"}>{fields[key] || hint}</span></div>;
  }
  return <div className="setup-page"><header className="setup-header"><Logo /><div className="setup-header-actions"><Link href="/account/data" className="text-link">Account data</Link>{editing && <Link href="/app/settings" className="text-link">Back to settings</Link>}<LogoutButton /></div></header><main id="main" className="setup-layout"><aside className="setup-sidebar"><p className="eyebrow">YOUR MONEY, YOUR WAY</p><h2>A little setup.<br />A clearer tomorrow.</h2><p className="muted">A wallet is all you need to begin. Add the rest at your own pace.</p><ol className="setup-steps">{steps.map((label, index) => <li key={label} aria-current={step === index ? "step" : undefined}><span>{index < step ? <Check size={15} /> : index + 1}</span>{label}</li>)}</ol><p className="field-hint">Your progress saves when you continue or go back.</p></aside><Card className="setup-card"><div className="setup-progress"><span>Step {step + 1} of 6</span><span>{editing ? "Edit your setup" : "Make yourself at home"}</span></div><Progress value={(step + 1) / 6 * 100} label="Account setup progress" tone="lime" /><div className="setup-heading"><span className="setup-icon">{step === 1 ? <Wallet size={25} /> : <Sprout size={25} />}</span><h1 tabIndex={-1} ref={heading}>{titles[step]}</h1></div>
      {verified && <p className="notice" role="status">Email confirmed. Welcome to your personal money space.</p>}
      <div ref={feedback} tabIndex={-1}>{error && <p className="form-error" role="alert">{error}</p>}{sessionExpired && <Link href="/login" className="text-link">Log in again</Link>}{conflict && <button className="text-link" onClick={() => window.location.reload()}>Reload saved setup</button>}</div>
      <form onSubmit={event => { event.preventDefault(); if (step < 5) void save(step + 1, step === 4); }} noValidate><fieldset disabled={busy} className="form-fields">
        {step === 0 && <div className="setup-welcome"><p className="setup-lead">Hi, {displayName}.</p><p className="muted">Let’s set up your money space so you can start making every peso count.</p><div className="notice">Create your first manually tracked wallet, tell us your money routine, and choose what matters to you. Optional steps can wait.</div></div>}
        {step === 1 && walletLocked && <p className="notice">Your wallet is already set up. Manage its details and balance corrections on the <Link className="text-link" href="/app/wallets">Wallets page</Link>. Continue to update your income routine and optional plans.</p>}{step === 1 && !walletLocked && <><p className="muted">Cash, GCash, Maya, or a personal bank account — choose one place to start. These are manually tracked wallets, with no bank connections.</p><fieldset className="wallet-options"><legend className="field-label">Wallet type</legend><div className="choice-grid">{Object.entries(walletTypes).map(([key, label]) => <label className="choice" key={key}><input type="radio" name="walletType" value={key} checked={data.walletType === key} onChange={() => change("walletType", key as SetupData["walletType"])} />{label}</label>)}</div>{fields.walletType && <p className="field-error">{fields.walletType}</p>}</fieldset>{field("walletName", "Wallet name", "text", "For example: Cash, GCash, Maya, or Personal Savings.")}{field("openingBalance", "Opening balance (PHP)", "text", "Enter pesos, such as 1250.50. An opening balance is not income.")}<p className="field-hint">You can go back and edit this before finishing. Savings wallets are excluded from spendable funds by default.</p></>}
        {step === 2 && <><p className="muted">This is a reminder of money you expect. It won’t increase your wallet balance.</p><label className="field">Income frequency<select value={data.frequency} onChange={event => change("frequency", event.target.value as SetupData["frequency"])}>{Object.entries(frequencies).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select>{fields.frequency && <span className="field-error">{fields.frequency}</span>}</label>{data.frequency === "SEMIMONTHLY" && <><div className="form-columns">{field("firstPayday", "First payday (day of month)")}{field("secondPayday", "Second payday (day of month)")}</div><p className="field-hint">Choose two calendar days, such as 15 and 30. Days missing from a shorter month use its last day. This is different from every two weeks.</p></>}{field("nextExpectedDate", "Next expected income date", "date")}{field("expectedAmount", "Expected income amount (PHP, optional)", "text", "Only an actual recorded income transaction adds money.")}</>}
        {step === 3 && <><p className="muted">Pick any that feel right. We’ll keep these in mind as you get started.</p><fieldset className="priority-options"><legend className="sr-only">Financial priorities (optional)</legend>{priorityOptions.map(label => <label className="choice" key={label}><input type="checkbox" checked={data.priorities.includes(label)} onChange={event => change("priorities", event.target.checked ? [...data.priorities, label] : data.priorities.filter(value => value !== label))} />{label}</label>)}</fieldset>{fields.priorities && <p className="field-error">{fields.priorities}</p>}</>}
        {step === 4 && <><p className="muted">Completely optional. Save your intentions now, or skip and return in Settings. No money is reserved or moved.</p><div className="form-columns">{field("periodStart", "Budget period starts", "date")}{field("periodEnd", "Budget period ends", "date")}</div>{field("nextIncomeDate", "Planning next income date (optional)", "date", "Leave blank to use your income schedule date.")}<div className="form-columns">{field("expenseName", "Planned expense (optional)")}{field("expenseAmount", "Planned expense amount (PHP)")}</div><div className="form-columns">{field("goalName", "Savings goal (optional)")}{field("goalAmount", "Savings target (PHP)")}</div><p className="notice">These are setup plans. Record actual expenses on Transactions; funded savings and budget calculations arrive in later phases.</p></>}
        {step === 5 && <><p className="muted">Your money space is ready. Start tracking, planning, and making every peso count.</p><dl className="setup-summary"><div><dt>Your wallet</dt><dd>{data.walletName} · {walletTypes[data.walletType]}</dd></div><div><dt>Opening balance</dt><dd className="money">{formatPeso(parseCentavos(data.openingBalance))}</dd></div><div><dt>Income routine</dt><dd>{frequencies[data.frequency]}</dd></div><div><dt>Next expected income</dt><dd>{data.nextExpectedDate || "Set manually later"}</dd></div><div><dt>Your priorities</dt><dd>{data.priorities.join(", ") || "Choose these later"}</dd></div><div><dt>Budget period</dt><dd>{data.periodStart ? `${data.periodStart} to ${data.periodEnd}` : "Set up later in Settings"}</dd></div></dl><Button asChild><Link href="/app">Go to My Dashboard <ArrowRight size={16} /></Link></Button></>}
        {step < 5 && <div className="setup-actions">{step > 0 && <Button variant="secondary" onClick={() => void save(step - 1, false, data, true)}>Back</Button>}<Button type="submit" disabled={busy}>{busy ? <><LoaderCircle className="loading-spin" size={16} /> Saving…</> : step === 4 ? "Finish setup" : "Continue"}<ArrowRight size={16} /></Button></div>}
        {step >= 2 && step <= 4 && <Button variant="ghost" onClick={skip} disabled={busy}>Skip for now</Button>}
        {saved && <p className="field-hint" role="status">Your progress is saved.</p>}
      </fieldset></form></Card></main></div>;
}

