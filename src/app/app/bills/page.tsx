import Link from "next/link";
import { requireProfile } from "@/lib/auth/profile";
import { localToday } from "@/features/finance/domain";
import { billsData } from "@/features/bills/read";
import { BillCreateButton } from "@/features/bills/forms";
import { BillList } from "@/features/bills/list";
import { Card } from "@/components/ui/card";
export const metadata={title:"Bills"};
export default async function BillsPage({searchParams}:{searchParams:Promise<{view?:string;page?:string}>}){
 const profile=await requireProfile(true),query=await searchParams,today=localToday(new Date(),profile.preferences?.timezone);
 const views=["open","today","overdue","soon","upcoming","paid","skipped","templates","archived"],view=views.includes(query.view??"")?query.view!:"open",raw=Number(query.page??1),page=Number.isInteger(raw)&&raw>0&&raw<=10000?raw:1;
 const data=await billsData(profile.id,today,view,page),templates=view==="templates"||view==="archived",pages=Math.max(1,Math.ceil((templates?data.templateCount:data.total)/20));
 return <><div className="page-heading finance-heading"><div><p className="eyebrow">PLAN FOR WHAT IS DUE</p><h1>Your bills</h1><p className="muted">{data.dueToday} due today · {data.overdue} overdue · {today}</p></div><BillCreateButton options={data.options} today={today}/></div><nav className="target-tabs" aria-label="Bill views">{views.map(value=><Link key={value} href={`/app/bills?view=${value}`} aria-current={view===value?"page":undefined}>{({open:"All unpaid",soon:"Due in 7 days",templates:"Manage bills",archived:"Archived"} as Record<string,string>)[value]??value.replace(/^./,char=>char.toUpperCase())}</Link>)}</nav><p className="notice">Upcoming bills are expected obligations. Only recording a payment creates an expense. Reminders refresh when you open PISO. Automatic background reminders are not enabled yet.</p>{templates?<div className="target-grid">{data.templates.map(bill=><Card key={bill.id}><h2><Link href={`/app/bills/${bill.id}`}>{bill.name}</Link></h2><p>{bill.recurrence.toLowerCase()} · first due {bill.firstDueDate}</p><Link className="text-link" href={`/app/bills/${bill.id}`}>Manage bill and history →</Link></Card>)}</div>:<BillList rows={data.rows} hideBalances={profile.preferences?.hideBalances}/>}<nav className="finance-pagination" aria-label="Bill pages">{page>1&&<Link href={`/app/bills?view=${view}&page=${page-1}`}>Previous</Link>}<span>Page {page} of {pages}</span>{page<pages&&<Link href={`/app/bills?view=${view}&page=${page+1}`}>Next</Link>}</nav></>;
}
