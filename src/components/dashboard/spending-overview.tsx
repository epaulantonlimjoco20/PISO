"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { usePreview } from "@/features/preview/context";

const Chart=dynamic(()=>import("@/components/charts/spending-chart"),{ssr:false,loading:()=> <div className="chart-placeholder" role="status">Loading spending chart…</div>});
export function SpendingOverview() {
  const [period,setPeriod]=useState<"week"|"month">("week");
  const {money,hidden,state:{transactions:previewTransactions}}=usePreview();
  const expenses=previewTransactions.filter(t=>t.type==="expense");
  const largest=[...new Set(expenses.map(t=>t.category))].map(name=>({name,amount:expenses.filter(t=>t.category===name).reduce((s,t)=>s+t.amount,0n)})).toSorted((a,b)=>a.amount===b.amount?0:a.amount>b.amount?-1:1)[0]?.name;
  const total=expenses.reduce((sum,t)=>sum+t.amount,0n);
  const week=Array.from({length:7},(_,i)=>{const date=`2026-06-${String(9+i).padStart(2,"0")}`;return {label:["Tue","Wed","Thu","Fri","Sat","Sun","Mon"][i],amount:Number(expenses.filter(t=>t.date===date).reduce((s,t)=>s+t.amount,0n))/100};});
  const month=[1,8,15,22,29].map(start=>({label:`Jun ${start}`,amount:Number(expenses.filter(t=>{const day=Number(t.date.slice(-2));return day>=start&&day<start+7;}).reduce((s,t)=>s+t.amount,0n))/100}));
  return <Card className="spending-card"><CardHeader title="Spending overview" description={period==="week"?"June 9–15, 2026 · Sample week":"June 2026 · Sample month"} action={<div className="segmented" aria-label="Chart period"><button onClick={()=>setPeriod("week")} aria-pressed={period==="week"}>Week</button><button onClick={()=>setPeriod("month")} aria-pressed={period==="month"}>Month</button></div>}/><div className="chart-summary"><strong className="money">{money(total)}</strong><span className="muted">recorded sample expenses</span><span className="chart-legend"><i/> Expenses</span></div><div className="chart-container">{hidden?<div className="chart-placeholder">Chart hidden while monetary values are private.</div>:<Chart data={period==="week"?week:month}/>}</div><p className="chart-description muted">{expenses.length} sample expenses total {money(total)}. {largest} is the largest category. {period==="month"?"Weeks without sample records show zero; this is not a complete financial history.":"Income and transfers are excluded."}</p></Card>;
}
