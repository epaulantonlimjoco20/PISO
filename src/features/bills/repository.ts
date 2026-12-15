import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { withOwnerLock } from "@/features/finance/repository";
import { planningTransaction,dateOnly } from "@/features/planning/repository";
import { syncAccountNotifications } from "@/features/notifications/sync";
import { occurrenceDates,type BillView,type OccurrenceView,type PaymentView } from "./domain";
import type { BillRepository } from "./engine";
export const billView=(row:Prisma.BillGetPayload<object>):BillView=>({...row,amountCentavos:row.amountCentavos.toString(),firstDueDate:dateOnly(row.firstDueDate),customDates:row.customDates.map(dateOnly),recurrence:row.recurrence as BillView["recurrence"],archivedAt:row.archivedAt?.toISOString()??null});
export const occurrenceView=(row:Prisma.BillOccurrenceGetPayload<object>):OccurrenceView=>({...row,amountCentavos:row.amountCentavos.toString(),dueDate:dateOnly(row.dueDate),skippedAt:row.skippedAt?.toISOString()??null,cancelledAt:row.cancelledAt?.toISOString()??null});
export const paymentView=(row:Prisma.BillPaymentGetPayload<object>):PaymentView=>({...row,consumedCentavos:row.consumedCentavos.toString(),reversedAt:row.reversedAt?.toISOString()??null,createdAt:row.createdAt.toISOString()});
const date=(value:string)=>new Date(`${value}T00:00:00Z`);
export const billRepository:BillRepository={transaction:(owner,work)=>withOwnerLock(owner,tx=>work({
 ...planningTransaction(tx,owner),
 async bills(){return(await tx.bill.findMany({where:{userId:owner,archivedAt:null}})).map(billView);},
 async bill(id){const row=await tx.bill.findFirst({where:{id,userId:owner}});return row?billView(row):null;},
 async saveBill(row,create){const data={name:row.name,amountCentavos:BigInt(row.amountCentavos),categoryId:row.categoryId,preferredWalletId:row.preferredWalletId,reservationId:row.reservationId,firstDueDate:date(row.firstDueDate),recurrence:row.recurrence,customDates:row.customDates.map(date),reminderDays:row.reminderDays,remindersEnabled:row.remindersEnabled,note:row.note,archivedAt:row.archivedAt?new Date(row.archivedAt):null,version:row.version};if(create)await tx.bill.create({data:{id:row.id,userId:owner,...data}});else await tx.bill.updateMany({where:{id:row.id,userId:owner},data});},
 async editFuture(before,after,today){const where={userId:owner,billId:after.id,dueDate:{gte:date(today)},skippedAt:null,payments:{none:{reversedAt:null}}};const changed=before.firstDueDate!==after.firstDueDate||before.recurrence!==after.recurrence||JSON.stringify(before.customDates)!==JSON.stringify(after.customDates);if(changed)await tx.billOccurrence.updateMany({where,data:{cancelledAt:new Date(),version:{increment:1}}});const dates=occurrenceDates(after,today).filter(day=>day>=today).map(date);await tx.billOccurrence.updateMany({where:{...where,dueDate:{in:dates}},data:{name:after.name,amountCentavos:BigInt(after.amountCentavos),categoryId:after.categoryId,preferredWalletId:after.preferredWalletId,note:after.note,cancelledAt:null,version:{increment:1}}});},
 async occurrence(id){const row=await tx.billOccurrence.findFirst({where:{id,userId:owner}});return row?occurrenceView(row):null;},
 async saveOccurrence(row){await tx.billOccurrence.updateMany({where:{id:row.id,userId:owner},data:{name:row.name,amountCentavos:BigInt(row.amountCentavos),categoryId:row.categoryId,preferredWalletId:row.preferredWalletId,note:row.note,skippedAt:row.skippedAt?new Date(row.skippedAt):null,cancelledAt:row.cancelledAt?new Date(row.cancelledAt):null,version:row.version}});},
 async activePayment(occurrenceId){const row=await tx.billPayment.findFirst({where:{userId:owner,occurrenceId,reversedAt:null}});return row?paymentView(row):null;},
 async payment(id){const row=await tx.billPayment.findFirst({where:{id,userId:owner}});return row?paymentView(row):null;},
 async savePayment(row,create){if(create)await tx.billPayment.create({data:{...row,userId:owner,consumedCentavos:BigInt(row.consumedCentavos),reversedAt:null,createdAt:new Date(row.createdAt)}});else await tx.billPayment.updateMany({where:{id:row.id,userId:owner,reversedAt:null},data:{reversedAt:row.reversedAt?new Date(row.reversedAt):null,reversalReason:row.reversalReason}});},
 async reservationBill(reservationId){const row=await tx.bill.findFirst({where:{userId:owner,reservationId}});return row?billView(row):null;},
 sync:today=>syncAccountNotifications(tx,owner,today),
}))};
