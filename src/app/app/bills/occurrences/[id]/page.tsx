import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth/profile";
import { localToday,uuidPattern } from "@/features/finance/domain";
import { occurrenceDetail } from "@/features/bills/read";
import { OccurrenceActions } from "@/features/bills/forms";
import { Card } from "@/components/ui/card";
import { formatPeso } from "@/lib/money";
export default async function OccurrencePage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{page?:string}>}){
 const profile=await requireProfile(true),{id}=await params,query=await searchParams;if(!uuidPattern.test(id))notFound();const raw=Number(query.page??1),page=Number.isInteger(raw)&&raw>0&&raw<=10000?raw:1,today=localToday(new Date(),profile.preferences?.timezone),data=await occurrenceDetail(profile.id,id,today,page);if(!data)notFound();const money=(amount:string)=>profile.preferences?.hideBalances?"••••••":formatPeso(BigInt(amount));
 return <><Link href={`/app/bills/${data.row.billId}`} className="text-link">← Bill history</Link><div className="page-heading"><div><h1>{data.row.name}</h1><p className="muted">Due {data.row.dueDate} · {data.row.status.toLowerCase().replaceAll("_"," ")}</p></div></div><Card className="settings-card"><p className="bill-amount money">{money(data.row.amountCentavos)}</p><p>{data.row.note}</p><OccurrenceActions row={data.row} options={data.options} today={today} hideBalances={profile.preferences?.hideBalances}/></Card><Card className="settings-card"><h2>Payment history</h2>{!data.history.length&&<p>No payment recorded for this occurrence.</p>}{data.history.map(payment=><article className="planning-obligation" key={payment.id}><strong>{money(payment.amountCentavos)} · {payment.occurredAt}</strong><span>{payment.reversedAt?`Reversed: ${payment.reversalReason}`:"Recorded payment"}</span><Link className="text-link" href={`/app/transactions/${payment.transactionId}`}>Expense and audit history →</Link></article>)}<nav className="finance-pagination" aria-label="Payment history pages">{page>1&&<Link href={`?page=${page-1}`}>Previous</Link>}<span>Page {page} of {Math.max(1,Math.ceil(data.historyTotal/20))}</span>{page*20<data.historyTotal&&<Link href={`?page=${page+1}`}>Next</Link>}</nav></Card></>;
}
