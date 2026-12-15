import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth/profile";
import { localToday,uuidPattern } from "@/features/finance/domain";
import { billDetail } from "@/features/bills/read";
import { BillForm,BillArchive } from "@/features/bills/forms";
import { BillList } from "@/features/bills/list";
import { Card } from "@/components/ui/card";
export default async function BillPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{page?:string}>}){
 const profile=await requireProfile(true),{id}=await params,query=await searchParams;if(!uuidPattern.test(id))notFound();const raw=Number(query.page??1),page=Number.isInteger(raw)&&raw>0&&raw<=10000?raw:1,today=localToday(new Date(),profile.preferences?.timezone),data=await billDetail(profile.id,id,today,page);if(!data)notFound();
 return <><Link href="/app/bills" className="text-link">← Your bills</Link><div className="page-heading finance-heading"><h1>{data.bill.name}</h1><BillArchive bill={data.bill}/></div>{!data.bill.archivedAt&&<Card className="settings-card"><h2>Edit bill</h2><BillForm options={data.options} today={today} bill={data.bill}/></Card>}<h2>Scheduled occurrences and history</h2><BillList rows={data.rows} hideBalances={profile.preferences?.hideBalances}/><nav className="finance-pagination" aria-label="Occurrence pages">{page>1&&<Link href={`?page=${page-1}`}>Previous</Link>}<span>Page {page} of {Math.max(1,Math.ceil(data.total/20))}</span>{page*20<data.total&&<Link href={`?page=${page+1}`}>Next</Link>}</nav></>;
}
