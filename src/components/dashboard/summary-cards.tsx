"use client";

import { CircleDollarSign, ShieldCheck, Sparkles, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { usePreview } from "@/features/preview/context";
import { divideCentavos } from "@/lib/money";

export function SummaryCards() {
  const { money, totals: previewTotals, days } = usePreview();
  const summaries = [
  {
    label: "Total tracked balance",
    value: previewTotals.total,
    icon: Wallet,
    description: "Across 4 sample wallets",
  },
  {
    label: "Reserved funds",
    value: previewTotals.reservations,
    icon: ShieldCheck,
    description: "Bills & allocated savings",
  },
  {
    label: "Available to spend",
    value: previewTotals.available,
    icon: CircleDollarSign,
    description: "Eligible funds minus reservations",
  },
];

  return (
    <div className="summary-grid">
      {summaries.map((summary) => (
        <Card className="summary-card" key={summary.label}>
          <div className="summary-label">
            <span>{summary.label}</span>
            <summary.icon size={17} />
          </div>
          <strong className="money">{money(summary.value)}</strong>
          <p>{summary.description}</p>
        </Card>
      ))}
      <Card className="summary-card daily-card">
        <div className="summary-label">
          <span>Daily spending guide</span>
          <Sparkles size={17} />
        </div>
        <strong className="money">
          {money(divideCentavos(previewTotals.available, days))}
          <small> / day</small>
        </strong>
        <p>{days} days in your sample spending cycle</p>
      </Card>
    </div>
  );
}
