"use client";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { SummaryCards } from "@/components/dashboard/summary-cards";
import { CyclePreview } from "@/components/dashboard/cycle-preview";
import { BudgetPreview, BillsPreview, QuickActionPreview, SavingsPreview } from "@/components/dashboard/supporting-panels";
import { SpendingOverview } from "@/components/dashboard/spending-overview";
import { TransactionList } from "@/components/transactions/transaction-list";
import { usePreview } from "@/features/preview/context";

export default function DashboardPage() {
  const { state: { transactions: previewTransactions } } = usePreview();
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">MONDAY, JUNE 15, 2026 · EXAMPLE DAY</p>
          <h1>A fresh view of your money<span>.</span></h1>
          <p className="muted">A little clarity for today. A little confidence for what’s next.</p>
        </div>
        <Button disabled title="Direct transaction entry requires an account"><Plus size={16} /> Add transaction</Button>
      </div>
      <SummaryCards />
      <div className="dashboard-grid">
        <div className="dashboard-primary">
          <CyclePreview />
          <SpendingOverview />
          <Card className="recent-card">
            <CardHeader
              title="Recent transactions"
              description="The everyday things, all in one place."
              action={<Link href="/preview/transactions" className="text-link inline-flex items-center gap-1">View all <ArrowUpRight size={14} /></Link>}
            />
            <TransactionList items={previewTransactions.slice(0, 5)} />
          </Card>
        </div>
        <div className="dashboard-secondary">
          <QuickActionPreview />
          <BudgetPreview />
          <BillsPreview />
          <SavingsPreview />
        </div>
      </div>
      <div className="dashboard-bottom-note">
        <span><span className="status-dot" /> Sample preview · Demo changes reset on reload</span>
        <Link href="/about">See what we’re building <ArrowRight size={13} /></Link>
      </div>
    </>
  );
}
