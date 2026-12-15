import "server-only";
import { getDb } from "@/lib/db";
import { RequestError } from "@/lib/http";
export const ACCOUNT_EXPORT_ROW_LIMIT=25000;
export const ACCOUNT_EXPORT_BYTE_LIMIT=20*1024*1024;
export function serializeAccountExport(value:unknown){return JSON.stringify(value,(_key,item)=>typeof item==="bigint"?item.toString():item,2);}
export async function exportAccount(owner:string,email:string|undefined){
  const value=await getDb().$transaction(async tx=>{
    const where={userId:owner};
    const sets:Array<{name:string;count:()=>Promise<number>;read:()=>Promise<unknown[]>}>=[
      {name:"wallets",count:()=>tx.wallet.count({where}),read:()=>tx.wallet.findMany({where,orderBy:{id:"asc"}})},
      {name:"categories",count:()=>tx.category.count({where}),read:()=>tx.category.findMany({where,orderBy:{id:"asc"}})},
      {name:"transactions",count:()=>tx.financialTransaction.count({where}),read:()=>tx.financialTransaction.findMany({where,orderBy:{id:"asc"}})},
      {name:"budgetCycles",count:()=>tx.budgetCycle.count({where}),read:()=>tx.budgetCycle.findMany({where,orderBy:{id:"asc"}})},
      {name:"budgetCycleWallets",count:()=>tx.budgetCycleWallet.count({where}),read:()=>tx.budgetCycleWallet.findMany({where,orderBy:[{cycleId:"asc"},{walletId:"asc"}]})},
      {name:"reservations",count:()=>tx.reservation.count({where}),read:()=>tx.reservation.findMany({where,orderBy:{id:"asc"}})},
      {name:"categoryBudgets",count:()=>tx.categoryBudget.count({where}),read:()=>tx.categoryBudget.findMany({where,orderBy:{id:"asc"}})},
      {name:"budgetWarnings",count:()=>tx.budgetWarning.count({where}),read:()=>tx.budgetWarning.findMany({where,orderBy:{id:"asc"}})},
      {name:"savingsGoals",count:()=>tx.savingsGoal.count({where}),read:()=>tx.savingsGoal.findMany({where,orderBy:{id:"asc"}})},
      {name:"savingsContributions",count:()=>tx.savingsContribution.count({where}),read:()=>tx.savingsContribution.findMany({where,orderBy:{id:"asc"}})},
      {name:"bills",count:()=>tx.bill.count({where}),read:()=>tx.bill.findMany({where,orderBy:{id:"asc"}})},
      {name:"billOccurrences",count:()=>tx.billOccurrence.count({where}),read:()=>tx.billOccurrence.findMany({where,orderBy:{id:"asc"}})},
      {name:"billPayments",count:()=>tx.billPayment.count({where}),read:()=>tx.billPayment.findMany({where,orderBy:{id:"asc"}})},
      {name:"notifications",count:()=>tx.notification.count({where}),read:()=>tx.notification.findMany({where,orderBy:{id:"asc"}})},
      {name:"financialAudit",count:()=>tx.financialAudit.count({where}),read:()=>tx.financialAudit.findMany({where,orderBy:{id:"asc"}})},
    ];
    let total=0;
    for(const set of sets){total+=await set.count();if(total>ACCOUNT_EXPORT_ROW_LIMIT)throw new RequestError("Your complete export exceeds the online limit. No partial file was created. Request an assisted export through the configured support contact.",413);}
    const profile=await tx.user.findUniqueOrThrow({where:{id:owner},include:{preferences:true,onboarding:true,incomeSchedule:true,setupPlan:true}});
    const records:Record<string,unknown>={};for(const set of sets)records[set.name]=await set.read();
    return {format:"piso-account",version:1,exportedAt:new Date().toISOString(),email:email??null,moneyEncoding:"Exact integer centavos encoded as strings",includesDeletedTransactions:true,profile,records,deletionRequest:await tx.accountDeletionRequest.findUnique({where:{userId:owner}})};
  },{isolationLevel:"RepeatableRead",maxWait:10000,timeout:30000});
  const json=serializeAccountExport(value);
  if(Buffer.byteLength(json,"utf8")>ACCOUNT_EXPORT_BYTE_LIMIT)throw new RequestError("Your complete export exceeds 20 MB. No partial file was created. Request an assisted export through the configured support contact.",413);
  return json;
}
