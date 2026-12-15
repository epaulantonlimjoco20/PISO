"use client";

import { ArrowDownLeft, ArrowLeftRight, Calculator, CalendarDays, Plus, ShieldCheck, Target } from "lucide-react";
import Link from "next/link";
import { Card, CardHeader } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { usePreview } from "@/features/preview/context";

const quickActions = [
  { name: "Expense", icon: Plus },
  { name: "Income", icon: ArrowDownLeft },
  { name: "Transfer", icon: ArrowLeftRight },
  { name: "Affordability", icon: Calculator },
];

export function QuickActionPreview() {
  return (
    <Card className="quick-card">
      <CardHeader title="A little less admin" description="Explore your money tools" />
      <div className="quick-actions">
        {quickActions.map((action) => (
          action.name === "Affordability" ? <Link href="/preview/affordability" key={action.name}><span><action.icon size={19} /></span>{action.name}</Link> : <button disabled key={action.name} title="Direct transaction entry requires an account">
            <span><action.icon size={19} /></span>{action.name}
          </button>
        ))}
      </div>
    </Card>
  );
}

export function BudgetPreview() {
  const { money, hidden, budgets: previewBudgets } = usePreview();
  return (
    <Card>
      <CardHeader title="Budget check-in" description="June 2026 · Sample category limits" action={<Link href="/preview/budgets" className="text-link">Manage</Link>} />
      {previewBudgets.map((budget) => {
        const utilization = Number(budget.spent * 100n / budget.limit);
        return (
          <div className="budget-row" key={budget.name}>
            <div className="budget-row-top">
              <strong>{budget.name}</strong><span>{hidden ? "••%" : `${utilization}%`}</span>
            </div>
            <Progress value={hidden ? 0 : utilization} label={`${budget.name} budget utilization`} tone={budget.tone} />
            <p><span className="money">{money(budget.spent)}</span><span className="muted"> of {money(budget.limit)}</span></p>
          </div>
        );
      })}
      <p className="tiny-note">Category limits are not funded reservations.</p>
    </Card>
  );
}

export function BillsPreview() {
  const { money, state } = usePreview();
  const previewBills = state.bills.filter(b => !b.paid);
  return (
    <Card id="upcoming-bills">
      <CardHeader title="Coming up" description="Sample upcoming obligations" action={<Link href="/preview/bills" className="text-link">View bills</Link>} />
      {!previewBills.length && <p className="muted">All sample bills are paid.</p>}
      {previewBills.map((bill) => (
        <div className="bill-row" key={bill.id}>
          <span className="bill-icon"><CalendarDays size={17} /></span>
          <div><strong>{bill.name}</strong><p>Due {bill.dueDate}</p></div>
          <strong className="money">{money(bill.amount)}</strong>
        </div>
      ))}
      <div className="bill-note"><ShieldCheck size={14} /><span>Included in sample reserved funds</span></div>
    </Card>
  );
}

export function SavingsPreview() {
  const { money, hidden, state: { goals: previewGoals } } = usePreview();
  return (
    <Card className="goal-card">
      <CardHeader title="Something to look forward to" action={<Link href="/preview/savings" className="text-link">View goals</Link>} />
      {previewGoals.map((goal) => (
        <div key={goal.id}>
          <div className="goal-title">
            <span className="goal-icon"><Target size={21} /></span>
            <div><h3>{goal.label}</h3><p className="muted">{goal.name}</p></div>
          </div>
          <p className="goal-amount">
            <strong className="money">{money(goal.allocated)}</strong><span className="muted"> / {money(goal.target)}</span>
          </p>
          <Progress value={hidden ? 0 : Number(goal.allocated * 100n / goal.target)} label={`${goal.label} savings goal`} tone="lime" />
          <p className="tiny-note">Allocated from eligible funds, not added money.</p>
        </div>
      ))}
    </Card>
  );
}
