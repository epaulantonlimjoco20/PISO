import { FinanceError,validDate,uuidPattern } from "../finance/domain.ts";
import { addDays } from "../targets/domain.ts";
export type InsightFilters={preset:string;start:string;end:string;wallets:string[];categories:string[]};
export const weekStart=(day:string)=>{const date=new Date(`${day}T00:00:00Z`);return addDays(day,-((date.getUTCDay()+6)%7));};
export function insightFilters(input:Record<string,unknown>,today:string):InsightFilters{
 const preset=typeof input.preset==="string"?input.preset:"month";
 let start="",end=today;
 if(preset==="week")start=weekStart(today);else if(preset==="month")start=`${today.slice(0,7)}-01`;else if(preset==="last-month"){end=addDays(`${today.slice(0,7)}-01`,-1);start=`${end.slice(0,7)}-01`;}else if(preset==="custom"){start=typeof input.start==="string"?input.start:"";end=typeof input.end==="string"?input.end:"";}else throw new FinanceError("Choose a supported date preset.");
 if(!validDate(start)||!validDate(end)||end<start||end>today||(new Date(end).getTime()-new Date(start).getTime())/86400000>365)throw new FinanceError("Choose an ordered date range of up to 366 days, ending today or earlier.");
 const ids=(key:string)=>{const raw=input[key],values=raw===undefined||raw===""?[]:typeof raw==="string"?[raw]:raw;if(!Array.isArray(values)||values.length>100||values.some(id=>typeof id!=="string"||!uuidPattern.test(id))||new Set(values).size!==values.length)throw new FinanceError("Choose valid, distinct wallet and category filters.");return values as string[];};
 return{preset,start,end,wallets:ids("wallet"),categories:ids("category")};
}
export type FlowRow={day:string;type:"INCOME"|"EXPENSE"|"ADJUSTMENT";centavos:string;count:string};
export function summarizeFlows(rows:FlowRow[],range?:{start:string;end:string}){
 let income=0n,expenses=0n,adjustments=0n,count=0n;const weekly=new Map<string,bigint>(),monthly=new Map<string,{income:bigint;expenses:bigint}>();
 for(const row of rows){const amount=BigInt(row.centavos);if(row.type==="ADJUSTMENT"){adjustments+=amount;continue;}count+=BigInt(row.count);const month=row.day.slice(0,7),bucket=monthly.get(month)??{income:0n,expenses:0n};if(row.type==="INCOME"){income+=amount;bucket.income+=amount;}else{expenses+=amount;bucket.expenses+=amount;const week=weekStart(row.day);weekly.set(week,(weekly.get(week)??0n)+amount);}monthly.set(month,bucket);}
 if(range){for(let day=range.start;day<=range.end;day=addDays(day,1)){const week=weekStart(day),month=day.slice(0,7);if(!weekly.has(week))weekly.set(week,0n);if(!monthly.has(month))monthly.set(month,{income:0n,expenses:0n});}}
 return{incomeCentavos:income.toString(),expenseCentavos:expenses.toString(),netCentavos:(income-expenses).toString(),adjustmentCentavos:adjustments.toString(),count:count.toString(),weekly:[...weekly].sort(([a],[b])=>a.localeCompare(b)).map(([period,centavos])=>({period,expenseCentavos:centavos.toString()})),monthly:[...monthly].sort(([a],[b])=>a.localeCompare(b)).map(([period,row])=>({period,incomeCentavos:row.income.toString(),expenseCentavos:row.expenses.toString()}))};
}
export function normalizedAmount(amount:string,maximum:bigint){return maximum>0n?Number(BigInt(amount)*10000n/maximum):0;}
