import "server-only";
import { getDb } from "@/lib/db";
import { FinanceError } from "@/features/finance/domain";
import { targetSummary } from "@/features/targets/read";
import { flowSql,topCategoriesSql } from "./sql";
import { summarizeFlows,type FlowRow,type InsightFilters } from "./domain";
export async function insightsData(owner:string,filters:InsightFilters,today:string){return getDb().$transaction(async tx=>{
 const wallets=await tx.wallet.findMany({where:{userId:owner},select:{id:true,name:true,archivedAt:true},orderBy:{name:"asc"}}),categories=await tx.category.findMany({where:{userId:owner},select:{id:true,name:true,isIncome:true},orderBy:{name:"asc"}});
 if(filters.wallets.some(id=>!wallets.some(row=>row.id===id))||filters.categories.some(id=>!categories.some(row=>row.id===id)))throw new FinanceError("A selected wallet or category is unavailable.",404);
 const rows=await tx.$queryRaw<FlowRow[]>(flowSql(owner,filters)),totals=summarizeFlows(rows,filters),top=await tx.$queryRaw<Array<{id:string;name:string;centavos:string}>>(topCategoriesSql(owner,filters));
 const other=BigInt(totals.expenseCentavos)-top.reduce((sum,row)=>sum+BigInt(row.centavos),0n);
 return{totals,categories:other>0n?[...top,{id:"other",name:"Other categories",centavos:other.toString()}]:top,walletOptions:wallets.map(row=>({...row,archivedAt:row.archivedAt?.toISOString()??null})),categoryOptions:categories,targets:await targetSummary(tx,owner,today)};
 },{isolationLevel:"RepeatableRead"});}
export type InsightsData=Awaited<ReturnType<typeof insightsData>>;
