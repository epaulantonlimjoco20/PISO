import { createHash, randomUUID } from "node:crypto";
import { MAX_INPUT_CENTAVOS, validateMoneyAmount } from "../../lib/money/index.ts";
import { FinanceError,validDate,uuidPattern,type MutationResult,type EntryRecord } from "../finance/domain.ts";
import type { PlanningTransaction } from "../planning/engine.ts";
import { recurrences,type BillView,type OccurrenceView,type PaymentView } from "./domain.ts";
export type BillTransaction=PlanningTransaction&{
  bills():Promise<BillView[]>;bill(id:string):Promise<BillView|null>;saveBill(row:BillView,create:boolean):Promise<void>;
  editFuture(before:BillView,after:BillView,today:string):Promise<void>;
  occurrence(id:string):Promise<OccurrenceView|null>;saveOccurrence(row:OccurrenceView):Promise<void>;
  activePayment(occurrenceId:string):Promise<PaymentView|null>;payment(id:string):Promise<PaymentView|null>;savePayment(row:PaymentView,create:boolean):Promise<void>;
  reservationBill(reservationId:string):Promise<BillView|null>;sync(today:string):Promise<void>;
};
export type BillRepository={transaction<T>(owner:string,work:(tx:BillTransaction)=>Promise<T>):Promise<T>};
const text=(input:Record<string,unknown>,key:string,max=80,optional=false)=>{const value=input[key]??"";if(typeof value!=="string"||value.trim().length>max||(!optional&&!value.trim()))throw new FinanceError(`Check ${key}.`,400,{[key]:`Enter ${optional?"up to":"1 to"} ${max} characters.`});return value.trim();};
const id=(input:Record<string,unknown>,key="id")=>{const value=input[key];if(typeof value!=="string"||!uuidPattern.test(value))throw new FinanceError("Choose a valid record.");return value;};
const money=(input:Record<string,unknown>)=>{try{return validateMoneyAmount(input.amount).toString();}catch{throw new FinanceError("Enter a positive peso amount with up to two decimals and no commas.",400,{amount:"Check the bill amount."});}};
const version=(input:Record<string,unknown>,current:number)=>{if(input.version!==current)throw new FinanceError("This bill changed. Refresh before trying again.",409);};
async function related(tx:BillTransaction,categoryId:string,walletId:string){const category=await tx.category(categoryId),wallet=await tx.wallet(walletId);if(!category||category.isIncome||category.archivedAt)throw new FinanceError("Choose an active expense category.");if(!wallet||wallet.archivedAt)throw new FinanceError("Choose one of your active wallets.");}
export async function executeBills(repository:BillRepository,owner:string|null,input:Record<string,unknown>,today:string):Promise<MutationResult>{
 if(!owner)throw new FinanceError("Please log in again.",401);
 const key=id(input,"key"),action=text(input,"action",40),hash=createHash("sha256").update(JSON.stringify(Object.fromEntries(Object.keys(input).filter(k=>k!=="key"&&k!=="userId").sort().map(k=>[k,input[k]])))).digest("hex");
 return repository.transaction(owner,async tx=>{
  const replay=await tx.operation(key);if(replay){if(replay.requestHash!==hash)throw new FinanceError("That submission key was used with different details.",409);return replay.result;}
  const now=new Date().toISOString();let resultId="";
  if(["bill.create","bill.update","bill.archive","bill.restore"].includes(action)){
   const create=action==="bill.create",current=create?null:await tx.bill(id(input));if(!create&&!current)throw new FinanceError("Bill not found.",404);if(current)version(input,current.version);
   let next:BillView;
   if(action==="bill.archive"||action==="bill.restore")next={...current!,archivedAt:action==="bill.archive"?now:null,reservationId:action==="bill.archive"?null:current!.reservationId,version:current!.version+1};
   else{
    if(current?.archivedAt)throw new FinanceError("Restore the bill before editing.");
    const categoryId=id(input,"categoryId"),preferredWalletId=id(input,"preferredWalletId");await related(tx,categoryId,preferredWalletId);
    const recurrence=text(input,"recurrence",12),firstDueDate=text(input,"firstDueDate",10);
    if(!recurrences.includes(recurrence as BillView["recurrence"])||!validDate(firstDueDate))throw new FinanceError("Choose a valid due date and recurrence.");
    const customDates=recurrence==="CUSTOM"?text(input,"customDates",450).split(/[\s,]+/).filter(Boolean):[];
    if(recurrence==="CUSTOM"&&(!customDates.length||customDates.length>36||customDates.some(date=>!validDate(date))||new Set(customDates).size!==customDates.length||[...customDates].sort()[0]!==firstDueDate))throw new FinanceError("Enter up to 36 distinct custom dates, starting with the first due date.");
    if(typeof input.remindersEnabled!=="boolean"||!Number.isInteger(input.reminderDays)||Number(input.reminderDays)<0||Number(input.reminderDays)>30)throw new FinanceError("Choose reminder preferences from zero to 30 days.");
    const reservationId=text(input,"reservationId",36,true)||null;
    if(reservationId){if(!uuidPattern.test(reservationId))throw new FinanceError("Choose a valid reservation.");const reservation=await tx.reservation(reservationId),linked=await tx.reservationBill(reservationId);if(!reservation||reservation.releasedAt||reservation.goalId||reservation.walletId!==preferredWalletId||(linked&&linked.id!==current?.id))throw new FinanceError("Choose an unlinked ordinary reservation in the preferred wallet. Savings allocations cannot fund bills.");}
    next={id:current?.id??randomUUID(),userId:owner,name:text(input,"name"),amountCentavos:money(input),categoryId,preferredWalletId,reservationId,firstDueDate,recurrence:recurrence as BillView["recurrence"],customDates:customDates.sort(),reminderDays:Number(input.reminderDays),remindersEnabled:input.remindersEnabled,note:text(input,"note",500,true),archivedAt:null,version:current?current.version+1:0};
    if(current&&(current.recurrence!==next.recurrence||current.firstDueDate!==next.firstDueDate||JSON.stringify(current.customDates)!==JSON.stringify(next.customDates))&&next.firstDueDate<today)throw new FinanceError("Start a changed recurrence today or later. Existing past occurrences keep their history.");
   }
   if((create||(action==="bill.restore"&&current?.archivedAt))&&(await tx.bills()).length>=100)throw new FinanceError("Archive an old bill first. Up to 100 active bills are supported.");
   await tx.saveBill(next,create);if(current&&action==="bill.update")await tx.editFuture(current,next,today);await tx.audit(next.id,action,current,next);resultId=next.id;
  }else if(["occurrence.pay","occurrence.skip","occurrence.unskip","occurrence.update","payment.reverse"].includes(action)){
   const payment=action==="payment.reverse"?await tx.payment(id(input)):null;if(action==="payment.reverse"&&(!payment||payment.reversedAt))throw new FinanceError("Payment not found or already reversed.",409);
   const occurrence=await tx.occurrence(payment?payment.occurrenceId:id(input));if(!occurrence)throw new FinanceError("Bill occurrence not found.",404);version(input,occurrence.version);
   const bill=await tx.bill(occurrence.billId);if(!bill)throw new FinanceError("Bill not found.",404);
   const paid=await tx.activePayment(occurrence.id);
   if(action!=="payment.reverse"&&(bill.archivedAt||occurrence.cancelledAt))throw new FinanceError("Restore the bill or choose an active occurrence first.");
   let next={...occurrence,version:occurrence.version+1};
   if(action==="occurrence.pay"){
    if(paid||occurrence.skippedAt)throw new FinanceError("This occurrence is already paid or skipped.",409);
    const walletId=id(input,"walletId"),occurredAt=text(input,"occurredAt",10);await related(tx,occurrence.categoryId,walletId);
    if(!validDate(occurredAt)||occurredAt>today||typeof input.useReservation!=="boolean")throw new FinanceError("Choose a payment date up to today and confirm reservation use.");
    let consumed=0n,reservationId:string|null=null;
    if(input.useReservation){if(!bill.reservationId)throw new FinanceError("No reservation is linked. Edit the bill or pay with unreserved funds.");const row=await tx.reservation(bill.reservationId);if(!row||row.releasedAt||row.goalId||row.walletId!==walletId)throw new FinanceError("The linked reservation is unavailable or uses a different wallet. Uncheck it to pay with unreserved funds.");reservationId=row.id;const funding=BigInt(row.fundedCentavos),amount=BigInt(occurrence.amountCentavos);consumed=funding<amount?funding:amount;const remaining=funding-consumed;const after={...row,fundedCentavos:remaining?remaining.toString():row.fundedCentavos,releasedAt:remaining===0n?now:null,version:row.version+1};await tx.saveReservation(after,false);await tx.audit(row.id,"bill.consume",row,after);}
    const entry:EntryRecord={id:randomUUID(),userId:owner,walletId,destinationWalletId:null,categoryId:occurrence.categoryId,type:"EXPENSE",amountCentavos:BigInt(occurrence.amountCentavos),merchant:occurrence.name,note:occurrence.note,occurredAt,createdAt:now,deletedAt:null,version:0,previousBalanceCentavos:null,targetBalanceCentavos:null};
    await tx.saveEntry(entry,true);await tx.assertSolvent([walletId]);await tx.audit(entry.id,"bill.payment",null,entry);
    const created:PaymentView={id:randomUUID(),userId:owner,occurrenceId:occurrence.id,transactionId:entry.id,reservationId,consumedCentavos:consumed.toString(),reversedAt:null,reversalReason:"",createdAt:now};await tx.savePayment(created,true);await tx.audit(created.id,action,null,created);resultId=created.id;
   }else if(action==="payment.reverse"){
    const entry=await tx.entry(payment!.transactionId),wallet=entry?await tx.wallet(entry.walletId):null;if(!entry||entry.deletedAt||!wallet||wallet.archivedAt)throw new FinanceError("Restore the payment wallet before reversing this expense.");
    if(typeof input.restoreReservation!=="boolean")throw new FinanceError("Choose whether to restore reservation funding.");
    const reason=text(input,"reason",500);const removed={...entry,deletedAt:now,version:entry.version+1};await tx.saveEntry(removed,false);
    if(input.restoreReservation&&payment!.reservationId&&BigInt(payment!.consumedCentavos)>0n){const row=await tx.reservation(payment!.reservationId);if(!row||row.walletId!==entry.walletId||row.goalId)throw new FinanceError("The original reservation changed. Reverse without restoring funding, then review it manually.");if(row.releasedAt&&(await tx.reservations()).length>=200)throw new FinanceError("Release another reservation or reverse without restoring funding.");const funding=(row.releasedAt?0n:BigInt(row.fundedCentavos))+BigInt(payment!.consumedCentavos);if(funding>MAX_INPUT_CENTAVOS)throw new FinanceError("Restored funding exceeds the reservation limit. Reverse without restoring it.");const after={...row,amountCentavos:(funding>BigInt(row.amountCentavos)?funding:BigInt(row.amountCentavos)).toString(),fundedCentavos:funding.toString(),releasedAt:null,version:row.version+1};await tx.saveReservation(after,false);await tx.audit(row.id,"bill.restoreFunding",row,after);}
    await tx.assertSolvent([entry.walletId]);await tx.audit(entry.id,"bill.reverse",entry,removed);const reversed={...payment!,reversedAt:now,reversalReason:reason};await tx.savePayment(reversed,false);await tx.audit(reversed.id,action,payment,reversed);resultId=reversed.id;
   }else{
    if(paid)throw new FinanceError("Reverse the payment before editing or skipping this occurrence.");
    if(action==="occurrence.skip")next.skippedAt=now;
    else if(action==="occurrence.unskip")next.skippedAt=null;
    else{if(occurrence.skippedAt)throw new FinanceError("Unskip the occurrence before editing.");const categoryId=id(input,"categoryId"),preferredWalletId=id(input,"preferredWalletId");await related(tx,categoryId,preferredWalletId);next={...next,amountCentavos:money(input),categoryId,preferredWalletId,note:text(input,"note",500,true)};}
    resultId=occurrence.id;
   }
   await tx.saveOccurrence(next);await tx.audit(occurrence.id,action,occurrence,next);
  }else throw new FinanceError("Unknown bill operation.");
  await tx.sync(today);const result={id:resultId,message:"Your bill changes are saved."};await tx.saveOperation(key,hash,result);return result;
 });
}
