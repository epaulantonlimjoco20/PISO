import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { seedCategories } from "@/features/finance/read";
import { planningWallets,reservationView } from "@/features/planning/repository";
import { addDays } from "@/features/targets/domain";
import { refreshAccountNotifications } from "@/features/notifications/sync";
import { billView,occurrenceView,paymentView } from "./repository";
import { occurrenceStatus } from "./domain";
async function options(tx:Prisma.TransactionClient,owner:string,billId?:string){return{wallets:await planningWallets(tx,owner),categories:await tx.category.findMany({where:{userId:owner,isIncome:false},select:{id:true,name:true,archivedAt:true},orderBy:{name:"asc"}}).then(rows=>rows.map(row=>({...row,archivedAt:row.archivedAt?.toISOString()??null}))),reservations:(await tx.reservation.findMany({where:{userId:owner,releasedAt:null,goalId:null,OR:[{bill:null},...(billId?[{bill:{id:billId}}]:[])]},take:200})).map(reservationView)};}
export type BillOptions=Awaited<ReturnType<typeof options>>;
const included={bill:true,payments:{where:{reversedAt:null},include:{transaction:true}}} satisfies Prisma.BillOccurrenceInclude;
function occurrenceItem(row:Prisma.BillOccurrenceGetPayload<{include:typeof included}>,today:string){return{...occurrenceView(row),bill:billView(row.bill),status:occurrenceStatus(occurrenceView(row),row.payments.length>0,today),payment:row.payments[0]?{...paymentView(row.payments[0]),occurredAt:row.payments[0].transaction.occurredAt.toISOString().slice(0,10)}:null};}
export async function billsData(owner:string,today:string,view="open",page=1){await refreshAccountNotifications(owner,today);await seedCategories(owner);return getDb().$transaction(async tx=>{
 const base:Prisma.BillOccurrenceWhereInput={userId:owner,cancelledAt:null,bill:{archivedAt:null},skippedAt:null,payments:{none:{reversedAt:null}}};
 let where:Prisma.BillOccurrenceWhereInput=base;
 if(view==="today")where={...base,dueDate:new Date(today)};else if(view==="overdue")where={...base,dueDate:{lt:new Date(today)}};else if(view==="soon")where={...base,dueDate:{gt:new Date(today),lte:new Date(addDays(today,7))}};else if(view==="upcoming")where={...base,dueDate:{gt:new Date(addDays(today,7))}};else if(view==="paid")where={userId:owner,payments:{some:{reversedAt:null}}};else if(view==="skipped")where={userId:owner,skippedAt:{not:null}};
 const rows=await tx.billOccurrence.findMany({where,include:included,orderBy:[{dueDate:view==="paid"?"desc":"asc"},{id:"asc"}],skip:(page-1)*20,take:20});
 const templatesWhere={userId:owner,archivedAt:view==="archived"?{not:null}:null};
 return{rows:rows.map(row=>occurrenceItem(row,today)),total:await tx.billOccurrence.count({where}),templates:(await tx.bill.findMany({where:templatesWhere,orderBy:[{createdAt:"desc"},{id:"asc"}],take:20,skip:(page-1)*20})).map(billView),templateCount:await tx.bill.count({where:templatesWhere}),options:await options(tx,owner),overdue:await tx.billOccurrence.count({where:{...base,dueDate:{lt:new Date(today)}}}),dueToday:await tx.billOccurrence.count({where:{...base,dueDate:new Date(today)}})};
 },{isolationLevel:"RepeatableRead"});}
export async function billDetail(owner:string,id:string,today:string,page=1){await refreshAccountNotifications(owner,today);return getDb().$transaction(async tx=>{const bill=await tx.bill.findFirst({where:{id,userId:owner}});if(!bill)return null;const rows=await tx.billOccurrence.findMany({where:{userId:owner,billId:id},include:included,orderBy:[{dueDate:"desc"},{id:"asc"}],skip:(page-1)*20,take:20});return{bill:billView(bill),rows:rows.map(row=>occurrenceItem(row,today)),total:await tx.billOccurrence.count({where:{userId:owner,billId:id}}),options:await options(tx,owner,id)};},{isolationLevel:"RepeatableRead"});}
export async function occurrenceDetail(owner:string,id:string,today:string,page=1){await refreshAccountNotifications(owner,today);return getDb().$transaction(async tx=>{const row=await tx.billOccurrence.findFirst({where:{id,userId:owner},include:included});if(!row)return null;const history=await tx.billPayment.findMany({where:{userId:owner,occurrenceId:id},include:{transaction:true},orderBy:[{createdAt:"desc"},{id:"asc"}],skip:(page-1)*20,take:20});return{historyTotal:await tx.billPayment.count({where:{userId:owner,occurrenceId:id}}),row:occurrenceItem(row,today),options:await options(tx,owner,row.billId),history:history.map(payment=>({...paymentView(payment),amountCentavos:payment.transaction.amountCentavos.toString(),occurredAt:payment.transaction.occurredAt.toISOString().slice(0,10)}))};},{isolationLevel:"RepeatableRead"});}
export type BillOccurrenceItem=Awaited<ReturnType<typeof billsData>>["rows"][number];
