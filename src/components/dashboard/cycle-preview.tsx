"use client";

import { CalendarDays, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { usePreview } from "@/features/preview/context";
import { divideCentavos } from "@/lib/money";

export function CyclePreview() {
  const { money, totals: previewTotals, days, state } = usePreview();
  const bills = state.bills.filter(b => !b.paid).reduce((sum, b) => sum + b.amount, 0n);
  const goals = state.goals.reduce((sum, g) => sum + g.allocated, 0n);
  return (
    <Card className="make-last">
      <div className="make-last-title">
        <span className="make-last-icon"><CalendarDays size={22} /></span>
        <div>
          <h2>Make my money last</h2>
          <p>Your essentials protected. Your everyday spending, clearer.</p>
        </div>
        <span className="badge">Sample cycle</span>
      </div>
      <div className="cycle-progress">
        <div><span>2026-06-15 to {state.endDate}</span><span>{days} budget days</span></div>
        <Progress value={0} label="Example cycle progress — first day" />
      </div>
      <details className="calculation">
        <summary>How is this calculated? <ChevronRight size={14} /></summary>
        <div>
          <p>Eligible wallets: <strong className="money">{money(previewTotals.eligible)}</strong></p>
          <p>
            Funded reservations: <strong className="money">− {money(previewTotals.reservations)}</strong>
            {" "}(bills {money(bills)} + goals {money(goals)})
          </p>
          <p>
            Available: <strong className="money">{money(previewTotals.available)}</strong>
            {" "}÷ {days} days = <strong className="money">{money(divideCentavos(previewTotals.available, days))}/day</strong>,
            rounded down to centavos.
          </p>
          <p>
            Today is included and the cycle end date is included. The savings
            wallet is excluded from eligible funds; expected income is not included.
            This is an illustrative planning guide.
          </p>
        </div>
      </details>
    </Card>
  );
}
