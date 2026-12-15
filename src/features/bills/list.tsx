import Link from "next/link";
import { displayCalendarDate } from "@/lib/dates";
import { Card } from "@/components/ui/card";
import { formatPeso } from "@/lib/money";
import type { BillOccurrenceItem } from "./read";
export function BillList({rows,hideBalances=false}:{rows:BillOccurrenceItem[];hideBalances?:boolean}){
 if(!rows.length)return <Card className="planning-empty"><h2>No occurrences in this view.</h2><p className="muted">Add a bill or choose another view. Future obligations are not expenses until payment is recorded.</p></Card>;
 return <div className="bill-list">{rows.map(row=><Card className="bill-row" key={row.id}><div><span className="planning-status">{row.status.toLowerCase().replaceAll("_"," ")}</span><h2 className="account-card-title"><Link href={`/app/bills/occurrences/${row.id}`}>{row.name}</Link></h2><p className="muted">Due <time dateTime={row.dueDate}>{displayCalendarDate(row.dueDate)}</time>{row.payment?` · paid ${displayCalendarDate(row.payment.occurredAt)}`:""}</p></div><strong className="money">{hideBalances?"••••••":formatPeso(BigInt(row.amountCentavos))}</strong><Link href={`/app/bills/occurrences/${row.id}`} className="button button-secondary">{row.payment?"View payment":"Review occurrence"}</Link></Card>)}</div>;
}
