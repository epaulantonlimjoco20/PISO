"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChartPie, Coffee, Eye, EyeOff, LayoutDashboard, ShoppingBag, Wallet } from "lucide-react";
import { previewBudgets, previewTotals, previewTransactions, previewWallets } from "@/features/preview/data";
import { divideCentavos, formatPeso } from "@/lib/money";

const sections = [
  { name: "Overview", icon: LayoutDashboard },
  { name: "Transactions", icon: ArrowLeftRight },
  { name: "Budgets", icon: ChartPie },
] as const;
const expenses = previewTransactions.filter(row => row.type === "expense");
const totalExpenses = expenses.reduce((sum, row) => sum + row.amount, 0n);
const daily = Array.from({ length: 7 }, (_, index) => expenses.filter(row => row.date <= `2026-06-${String(index + 9).padStart(2, "0")}`).reduce((sum, row) => sum + row.amount, 0n));
const line = daily.map((amount, index) => `${index * 80},${150 - Number(amount * 125n / totalExpenses)}`).join(" ");

/** A local, synthetic demo. Controls never submit or persist financial records. */
export function ProductShowcase() {
  const [section, setSection] = useState<typeof sections[number]["name"]>("Overview");
  const [hidden, setHidden] = useState(false);
  const money = (amount: bigint) => hidden ? "••••••" : formatPeso(amount);
  return <section className="product-demo" aria-label="Interactive PISO sample dashboard">
    <aside className="demo-sidebar">
      <span className="demo-wordmark">piso<span>.</span></span>
      <p className="demo-nav-caption">PERSONAL FINANCE</p>
      <nav aria-label="Sample dashboard sections">{sections.map(({ name, icon: Icon }) => <button type="button" key={name} aria-pressed={section === name} onClick={() => setSection(name)}><Icon size={17} /><span>{name}</span></button>)}</nav>
      <div className="demo-sidebar-bottom"><span className="demo-avatar">A</span><div><strong>Alex’s space</strong><small>Sample account</small></div></div>
    </aside>
    <div className="demo-workspace">
      <header className="demo-topbar"><span>{section}<small> / Personal</small></span><div><span className="demo-sample-label"><i /> Sample data</span><button type="button" className="demo-privacy" aria-label={hidden ? "Show sample amounts" : "Hide sample amounts"} aria-pressed={hidden} onClick={() => setHidden(value => !value)}>{hidden ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></header>
      <div className="demo-content">
        <div className="demo-heading"><div><p>MONDAY, JUNE 15, 2026</p><h2>{section === "Overview" ? "A little clarity goes a long way." : section === "Transactions" ? "The little things add up." : "A plan for the everyday."}</h2></div><Link href="/preview" aria-label="Open full PISO demo">Full demo <ArrowUpRight size={15} /></Link></div>
        <div className="demo-stats">{[
          { label: "Total tracked balance", amount: previewTotals.total, note: "Across 4 wallets" },
          { label: "Available to spend", amount: previewTotals.available, note: "After savings and reservations" },
          { label: "Your daily guide", amount: divideCentavos(previewTotals.available, 14), note: "14 days left in this sample cycle" },
        ].map(row => <div key={row.label}><p>{row.label}</p><strong>{money(row.amount)}</strong><small>{row.note}</small></div>)}</div>
        {section === "Overview" ? <div className="demo-overview-grid">
          <div className="demo-panel demo-spending"><div className="demo-panel-heading"><h3>Spending this week</h3><span>Jun 9–15</span></div><strong>{money(totalExpenses)}</strong><p>Cumulative recorded expenses</p><svg viewBox="0 0 480 180" role="img" aria-label={hidden ? "Sample spending chart hidden" : `Sample cumulative expenses: ${formatPeso(totalExpenses)}`} preserveAspectRatio="none"><path d="M0 45H480 M0 95H480 M0 145H480" className="demo-chart-grid" />{!hidden && <><polygon points={`0,180 ${line} 480,180`} className="demo-chart-fill" /><polyline points={line} className="demo-chart-line" /></>}</svg><div className="demo-chart-days"><span>Jun 9</span><span>Jun 12</span><span>Jun 15</span></div></div>
          <div className="demo-panel demo-wallets"><div className="demo-panel-heading"><h3>Your wallets</h3><Wallet size={16} /></div>{previewWallets.map((row, index) => <div className="demo-wallet-row" key={row.name}><span className={`demo-wallet-icon demo-color-${index}`}><Wallet size={16} /></span><div><strong>{row.name}</strong><small>{row.type}</small></div><b>{money(row.balance)}</b></div>)}</div>
        </div> : section === "Transactions" ? <div className="demo-panel demo-transactions"><div className="demo-panel-heading"><h3>Recent activity</h3><span>8 sample records</span></div>{previewTransactions.map(row => <div className="demo-transaction" key={row.id}><span className={`demo-wallet-icon ${row.type === "income" ? "demo-color-3" : "demo-color-0"}`}>{row.type === "income" ? <ArrowDownLeft size={16} /> : row.category === "Food & Drinks" ? <Coffee size={16} /> : <ShoppingBag size={16} />}</span><div><strong>{row.name}</strong><small>{row.category} · {row.wallet}</small></div><b className={row.type === "income" ? "demo-income" : ""}>{hidden ? "••••••" : `${row.type === "income" ? "+" : "−"}${formatPeso(row.amount)}`}</b></div>)}</div> : <div className="demo-panel demo-budgets"><div className="demo-panel-heading"><h3>Category budgets</h3><span>June sample</span></div>{previewBudgets.map((row, index) => <div className="demo-budget" key={row.name}><div><strong>{row.name}</strong><span>{money(row.spent)} <small>of {money(row.limit)}</small></span></div><div className={`demo-budget-track demo-color-${index}`}><span style={{ width: `${Number(row.spent * 100n / row.limit)}%` }} /></div><p>{money(row.limit - row.spent)} left in this category</p></div>)}</div>}
        <p className="demo-footnote">Illustrative records · Manually tracked · No bank connection</p>
      </div>
    </div>
  </section>;
}
