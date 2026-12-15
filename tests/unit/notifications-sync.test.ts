import {it,expect,vi} from "vitest";
vi.mock("server-only",()=>({}));
vi.mock("@/features/finance/repository",()=>({withOwnerLock:vi.fn()}));
vi.mock("@/features/bills/sync",()=>({materializeBills:vi.fn()}));
vi.mock("@/features/targets/warnings",()=>({syncBudgetWarnings:vi.fn()}));
import {syncAccountNotifications} from "@/features/notifications/sync";
import type {Prisma} from "@/generated/prisma/client";
function fixture(){
 const notices:Array<{key:string;userId:string;kind:string;resolvedAt:Date|null;readAt:Date|null}>=[],profile={onboardedAt:new Date(),preferences:{billNotifications:true,budgetNotifications:true,milestoneNotifications:true}},pending=[{id:"occurrence",name:"Rent",dueDate:new Date("2026-10-18"),bill:{reminderDays:3,remindersEnabled:true}}];
 const create=vi.fn(async({data}:{data:typeof notices})=>{for(const row of data)if(!notices.some(old=>old.userId===row.userId&&old.key===row.key))notices.push({...row,readAt:null,resolvedAt:null});});
 const update=vi.fn(async({where,data}:{where:{key:{in?:string[];notIn?:string[]};resolvedAt:unknown};data:{resolvedAt:Date|null;readAt?:null}})=>{for(const row of notices)if((where.key.in?where.key.in.includes(row.key):!where.key.notIn!.includes(row.key))&&(row.kind==="BILL_UPCOMING"||row.kind==="BILL_OVERDUE"))Object.assign(row,data);});
 const tx={user:{findUniqueOrThrow:async()=>profile},billOccurrence:{findMany:async()=>pending},notification:{createMany:create,updateMany:update},categoryBudget:{findMany:async()=>[]},savingsGoal:{findMany:async()=>[]}};
 return{notices,profile,pending,create,run:(today="2026-10-18")=>syncAccountNotifications(tx as unknown as Prisma.TransactionClient,"owner",today)};
}
it("production synchronization uses unique insert semantics and resolves paid reminders",async()=>{const f=fixture();await f.run();await f.run();expect(f.notices).toHaveLength(2);expect(f.create).toHaveBeenCalledWith(expect.objectContaining({skipDuplicates:true}));f.pending.length=0;await f.run();expect(f.notices.find(row=>row.key==="bill:occurrence:upcoming")!.resolvedAt).not.toBeNull();});
it("resolves the upcoming notice on becoming overdue and deduplicates the overdue state",async()=>{const f=fixture();await f.run();await f.run("2026-10-19");await f.run("2026-10-19");expect(f.notices.filter(row=>row.kind==="BILL_OVERDUE")).toHaveLength(1);expect(f.notices.find(row=>row.kind==="BILL_UPCOMING")!.resolvedAt).not.toBeNull();});
it("suppresses bill generation when disabled while retaining actual account updates",async()=>{const f=fixture();f.profile.preferences.billNotifications=false;await f.run();expect(f.notices.map(row=>row.key)).toEqual(["account:onboarded"]);});
it("reactivates one existing reminder when a corrected payment becomes pending again",async()=>{const f=fixture();await f.run();const pending=f.pending.pop()!;await f.run();f.pending.push(pending);await f.run();expect(f.notices.filter(row=>row.key==="bill:occurrence:upcoming")).toHaveLength(1);expect(f.notices.find(row=>row.kind==="BILL_UPCOMING")!.resolvedAt).toBeNull();});
