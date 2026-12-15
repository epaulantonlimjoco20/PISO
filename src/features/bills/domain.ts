import { FinanceError, validDate } from "../finance/domain.ts";
import { addDays } from "../targets/domain.ts";
export const recurrences = ["ONCE","WEEKLY","BIWEEKLY","MONTHLY","CUSTOM"] as const;
export type BillView = { id:string; userId:string; name:string; amountCentavos:string; categoryId:string; preferredWalletId:string; reservationId:string|null; firstDueDate:string; recurrence:typeof recurrences[number]; customDates:string[]; reminderDays:number; remindersEnabled:boolean; note:string; archivedAt:string|null; version:number };
export type OccurrenceView = { id:string;userId:string;billId:string;dueDate:string;name:string;amountCentavos:string;categoryId:string;preferredWalletId:string;note:string;skippedAt:string|null;cancelledAt:string|null;version:number };
export type PaymentView = { id:string;userId:string;occurrenceId:string;transactionId:string;reservationId:string|null;consumedCentavos:string;reversedAt:string|null;reversalReason:string;createdAt:string };
const dayNumber=(value:string)=>new Date(`${value}T00:00:00Z`).getTime()/86400000;
export function occurrenceDates(bill: Pick<BillView,"firstDueDate"|"recurrence"|"customDates">,today:string) {
  const anchor=bill.firstDueDate;
  if(!validDate(anchor)||!validDate(today)) throw new FinanceError("Choose a valid due date.");
  if(bill.recurrence==="ONCE")return[anchor];
  if(bill.recurrence==="CUSTOM")return [...new Set(bill.customDates)].sort();
  const from=addDays(today,-366),to=addDays(today,62);
  if(anchor>to)return[anchor];
  const dates:string[]=[];
  if(bill.recurrence==="MONTHLY"){
    const date=new Date(`${anchor}T00:00:00Z`),lower=new Date(`${from}T00:00:00Z`);
    const first=Math.max(0,(lower.getUTCFullYear()-date.getUTCFullYear())*12+lower.getUTCMonth()-date.getUTCMonth());
    for(let index=first;index<first+18;index++){
      const last=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+index+1,0));
      const due=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+index,Math.min(date.getUTCDate(),last.getUTCDate()))).toISOString().slice(0,10);
      if(due>to)break;if(due>=from&&due>=anchor)dates.push(due);
    }
  }else{
    const interval=bill.recurrence==="WEEKLY"?7:14,first=Math.max(0,Math.ceil((dayNumber(from)-dayNumber(anchor))/interval));
    for(let index=first;index<first+64;index++){const due=addDays(anchor,index*interval);if(due>to)break;dates.push(due);}
  }
  return dates.filter(validDate);
}
export function occurrenceStatus(row:Pick<OccurrenceView,"dueDate"|"skippedAt"|"cancelledAt">,paid:boolean,today:string){return row.cancelledAt?"CANCELLED":paid?"PAID":row.skippedAt?"SKIPPED":row.dueDate<today?"OVERDUE":row.dueDate===today?"DUE_TODAY":row.dueDate<=addDays(today,7)?"DUE_SOON":"UPCOMING";}
