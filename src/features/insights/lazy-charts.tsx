"use client";
import dynamic from "next/dynamic";
import { Card } from "@/components/ui/card";
import type { InsightsData } from "./read";
const Charts = dynamic(() => import("./charts").then(module => module.InsightCharts), { ssr: false, loading: () => <div className="chart-skeleton" role="status"><p>Loading charts. Exact figures are available in the report below.</p><span className="skeleton-block" aria-hidden="true" /></div> });
export function InsightCharts(props: { data: Pick<InsightsData,"totals"|"categories">; hideBalances?: boolean }) {
  // Do not download Recharts for private values or a report without activity.
  if(props.hideBalances)return <Card><p className="notice">Charts are hidden while monetary values are private. Change your privacy preference in Settings to view them.</p></Card>;
  if(props.data.totals.count === "0")return <Card><h2 className="account-card-title">No recorded income or expenses in this range.</h2><p className="muted">Try other filters or record a transaction.</p></Card>;
  return <Charts {...props} />;
}
