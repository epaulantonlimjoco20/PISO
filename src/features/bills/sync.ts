import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { occurrenceDates,type BillView } from "./domain";
export async function materializeBills(tx:Prisma.TransactionClient,owner:string,today:string){
 const bills=await tx.bill.findMany({where:{userId:owner,archivedAt:null},take:100});
 const rows=bills.flatMap(bill=>occurrenceDates({firstDueDate:bill.firstDueDate.toISOString().slice(0,10),recurrence:bill.recurrence as BillView["recurrence"],customDates:bill.customDates.map(date=>date.toISOString().slice(0,10))},today).map(dueDate=>({id:randomUUID(),userId:owner,billId:bill.id,dueDate:new Date(`${dueDate}T00:00:00Z`),name:bill.name,amountCentavos:bill.amountCentavos,categoryId:bill.categoryId,preferredWalletId:bill.preferredWalletId,note:bill.note})));
 if(rows.length)await tx.billOccurrence.createMany({data:rows,skipDuplicates:true});
}
