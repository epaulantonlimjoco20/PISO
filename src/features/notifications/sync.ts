import "server-only";
import { cache } from "react";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { withOwnerLock } from "@/features/finance/repository";
import { materializeBills } from "@/features/bills/sync";
import { syncBudgetWarnings } from "@/features/targets/warnings";
import { goalFunded,reachedThresholds } from "@/features/targets/domain";
import { budgetSpendingSql } from "@/features/targets/sql";
import { billNotice,goalNotices,type NoticeDraft } from "./domain";

export async function syncAccountNotifications(tx:Prisma.TransactionClient,owner:string,today:string){
 await materializeBills(tx,owner,today);await syncBudgetWarnings(tx,owner);
 const profile=await tx.user.findUniqueOrThrow({where:{id:owner},include:{preferences:true}}),prefs=profile.preferences;
 const drafts:NoticeDraft[]=[];
 if(profile.onboardedAt)drafts.push({key:"account:onboarded",kind:"ACCOUNT",title:"Your PISO account is ready",body:"Your initial setup is complete. Financial totals come from your manually tracked records.",href:"/app/settings"});
 const pending=await tx.billOccurrence.findMany({where:{userId:owner,cancelledAt:null,skippedAt:null,bill:{archivedAt:null},payments:{none:{reversedAt:null}}},include:{bill:true}});
 const activeBillKeys:string[]=[];
 for(const row of pending){const draft=billNotice({id:row.id,name:row.name,dueDate:row.dueDate.toISOString().slice(0,10),reminderDays:row.bill.reminderDays,remindersEnabled:row.bill.remindersEnabled},today);if(draft){activeBillKeys.push(draft.key);if(prefs?.billNotifications!==false)drafts.push(draft);}}
 await tx.notification.updateMany({where:{userId:owner,kind:{in:["BILL_UPCOMING","BILL_OVERDUE"]},resolvedAt:null,key:{notIn:activeBillKeys}},data:{resolvedAt:new Date()}});
 if(activeBillKeys.length&&prefs?.billNotifications!==false)await tx.notification.updateMany({where:{userId:owner,key:{in:activeBillKeys},resolvedAt:{not:null}},data:{resolvedAt:null,readAt:null}});
 if(prefs?.budgetNotifications!==false){
  const budgets=await tx.categoryBudget.findMany({where:{userId:owner,archivedAt:null,notificationsEnabled:true},take:100});
  if(budgets.length){const amounts=new Map((await tx.$queryRaw<Array<{id:string;spent:string}>>(budgetSpendingSql(owner,budgets.map(row=>row.id)))).map(row=>[row.id,BigInt(row.spent)]));const warnings=await tx.budgetWarning.findMany({where:{userId:owner,dismissedAt:null,OR:budgets.map(row=>({budgetId:row.id,periodStart:row.startDate,periodEnd:row.endDate}))}});for(const warning of warnings){const budget=budgets.find(row=>row.id===warning.budgetId)!;if(reachedThresholds(amounts.get(budget.id)??0n,budget.limitCentavos,budget.thresholds).includes(warning.threshold))drafts.push({key:`budget:${warning.id}`,kind:"BUDGET",title:`${budget.name} · ${warning.threshold===101?"budget exceeded":warning.threshold+"% reached"}`,body:`A spending threshold was reached for ${warning.periodStart.toISOString().slice(0,10)} to ${warning.periodEnd.toISOString().slice(0,10)}. Review current totals after any corrections.`,href:"/app/budgets/categories"});}}
 }
 if(prefs?.milestoneNotifications!==false){const goals=await tx.savingsGoal.findMany({where:{userId:owner,archivedAt:null},include:{reservations:{where:{userId:owner,releasedAt:null}}},take:100});for(const goal of goals)drafts.push(...goalNotices({id:goal.id,name:goal.name,targetCentavos:goal.targetCentavos.toString(),fundedCentavos:goalFunded(goal.id,goal.reservations.map(row=>({...row,amountCentavos:row.amountCentavos.toString(),fundedCentavos:row.fundedCentavos.toString(),dueDate:row.dueDate?.toISOString().slice(0,10)??null,releasedAt:null}))).toString()}));}
 if(drafts.length)await tx.notification.createMany({data:drafts.map(draft=>({...draft,id:randomUUID(),userId:owner})),skipDuplicates:true});
}
// React cache deduplicates the layout/page sync within one server render, not between users or requests.
export const refreshAccountNotifications=cache(async(owner:string,today:string)=>withOwnerLock(owner,tx=>syncAccountNotifications(tx,owner,today)));
