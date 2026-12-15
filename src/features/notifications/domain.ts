import { addDays } from "../targets/domain.ts";
export type NoticeDraft={key:string;kind:"BILL_UPCOMING"|"BILL_OVERDUE"|"BUDGET"|"SAVINGS"|"ACCOUNT";title:string;body:string;href:string};
export type NoticeView=NoticeDraft&{id:string;userId:string;readAt:string|null;resolvedAt:string|null;createdAt:string};
export type NoticePreferences={billNotifications:boolean;budgetNotifications:boolean;milestoneNotifications:boolean};
export function billNotice(row:{id:string;name:string;dueDate:string;reminderDays:number;remindersEnabled:boolean},today:string):NoticeDraft|null{
 if(!row.remindersEnabled||row.dueDate>addDays(today,row.reminderDays))return null;
 const overdue=row.dueDate<today;
 return{key:`bill:${row.id}:${overdue?"overdue":"upcoming"}`,kind:overdue?"BILL_OVERDUE":"BILL_UPCOMING",title:`${row.name} · ${overdue?"overdue":"due "+row.dueDate}`,body:`Due ${row.dueDate}. This is a planned obligation, not a recorded payment. Open the occurrence to review.`,href:`/app/bills/occurrences/${row.id}`};
}
export function goalNotices(goal:{id:string;name:string;targetCentavos:string;fundedCentavos:string}):NoticeDraft[]{
 return[25,50,75,100].filter(level=>BigInt(goal.fundedCentavos)*100n>=BigInt(goal.targetCentavos)*BigInt(level)).map(level=>({key:`goal:${goal.id}:${level}`,kind:"SAVINGS",title:`${goal.name} · ${level}% milestone`,body:"Your wallet-backed allocations reached this milestone when checked. Review the goal for its latest funding; this notification does not add money.",href:`/app/savings/${goal.id}`}));
}
