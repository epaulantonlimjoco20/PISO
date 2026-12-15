import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { budgetPeriod, budgetProgress, goalProgress, goalFunded, reachedThresholds, nextBudgetPeriod, type GoalView, type CategoryBudgetView } from "@/features/targets/domain";
import { executeTargets } from "@/features/targets/engine";
import { executeFinance } from "@/features/finance/engine";
import { executePlanning } from "@/features/planning/engine";
import { budgetGuide } from "@/features/planning/domain";
import { memoryFinance, ownerA, ownerB } from "../fixtures/finance-memory";
const today = "2026-10-18";
const budget: CategoryBudgetView = { id: "budget", userId: ownerA, categoryId: "food", name: "Food", frequency: "MONTHLY", startDate: "2026-10-01", endDate: "2026-10-31", limitCentavos: "300000", thresholds: [50,75,90,100,101], notificationsEnabled: true, archivedAt: null, version: 0 };
const goal: GoalView = { id: "goal", userId: ownerA, name: "Laptop", targetCentavos: "100001", targetDate: "2026-11-01", cadence: "WEEKLY", archivedAt: null, completedAt: null, version: 0 };
describe("category limits and savings projection math", () => {
  it("uses exact expenses and preserves overspending rather than clamping it", () => {
    expect(budgetProgress(budget,125000n,today)).toMatchObject({ remainingCentavos: "175000", percent: 41.66, status: "ON_TRACK" });
    expect(budgetProgress(budget,300001n,today)).toMatchObject({ remainingCentavos: "-1", status: "EXCEEDED", reached: [50,75,90,100,101] });
    expect(reachedThresholds(300000n,300000n,[100,101])).toEqual([100]);
  });
  it("uses inclusive weekly, calendar-month and custom periods", () => {
    expect(budgetPeriod("WEEKLY", "2026-12-29")).toEqual({ startDate: "2026-12-29", endDate: "2027-01-04" });
    expect(budgetPeriod("MONTHLY", "2028-02-15")).toEqual({ startDate: "2028-02-01", endDate: "2028-02-29" });
    expect(budgetPeriod("CUSTOM", today, today).endDate).toBe(today);
    for (const [start,end] of [["2026-02-30",today], [today,"2026-10-17"], [today,"2028-10-18"]]) expect(() => budgetPeriod("CUSTOM",start,end)).toThrow();
    expect(nextBudgetPeriod(budget)).toEqual({ startDate: "2026-11-01", endDate: "2026-11-30" });
  });
  it("classifies ended, upcoming, reached and archived periods consistently", () => {
    expect(budgetProgress(budget,300000n,today).status).toBe("REACHED");
    expect(budgetProgress(budget,0n,"2026-11-01").status).toBe("ENDED");
    expect(budgetProgress(budget,0n,"2026-09-30").status).toBe("UPCOMING");
    expect(budgetProgress({...budget,archivedAt:today},0n,today).status).toBe("ARCHIVED");
  });
  it("ceil-divides remaining targets over contributions including today", () => {
    expect(goalProgress(goal,0n,today)).toMatchObject({ periods: 3, suggestedCentavos: "33334", remainingCentavos: "100001", nextMilestone: 25 });
    expect(goalProgress({...goal,targetDate:today},50000n,today)).toMatchObject({ periods:1, suggestedCentavos:"50001", nextMilestone:50 });
  });
  it("clamps monthly contribution days without losing the original day", () => {
    expect(goalProgress({...goal,cadence:"MONTHLY",targetDate:"2027-03-31"},0n,"2027-01-31").periods).toBe(3);
    expect(goalProgress({...goal,cadence:"MONTHLY",targetDate:"2027-03-30"},0n,"2027-01-31").periods).toBe(2);
  });
  it("does not project overdue, completed, undated or fully funded goals", () => {
    for (const row of [{...goal,targetDate:"2026-10-17"},{...goal,targetDate:null},{...goal,completedAt:today},{...goal,archivedAt:today}]) expect(goalProgress(row,0n,today).suggestedCentavos).toBeNull();
    expect(goalProgress(goal,100002n,today)).toMatchObject({ remainingCentavos:"0", suggestedCentavos:null,status:"READY" });
  });
});
async function fixture() {
  const memory = memoryFinance();
  const finance = (input: Record<string,unknown>, owner=ownerA) => executeFinance(memory.repository,owner,{key:randomUUID(),...input},today);
  const run = (input: Record<string,unknown>, owner:string|null=ownerA) => executeTargets(memory.repository,owner,{key:randomUUID(),...input},today);
  const plan = (input: Record<string,unknown>) => executePlanning(memory.repository,ownerA,{key:randomUUID(),...input},today);
  const cash = (await finance({action:"wallet.create",name:"Cash",type:"CASH",openingBalance:"5000",includeInSpendable:true})).id;
  const bank = (await finance({action:"wallet.create",name:"Bank",type:"BANK",openingBalance:"1000",includeInSpendable:true})).id;
  const food = memory.state().categories.find(row=>row.userId===ownerA&&!row.isIncome)!.id;
  const salary = memory.state().categories.find(row=>row.userId===ownerA&&row.isIncome)!.id;
  const budgetInput = {action:"budget.create",name:"Food",categoryId:food,frequency:"MONTHLY",startDate:today,limit:"3000",thresholds:[50,75,90,100,101],notificationsEnabled:true};
  const goalInput = {action:"goal.create",name:"Laptop",target:"1000",cadence:"WEEKLY",targetDate:"2026-11-01"};
  const expense = (amount:string,extra:Record<string,unknown>={})=>finance({action:"transaction.create",type:"EXPENSE",walletId:cash,categoryId:food,amount,occurredAt:today,...extra});
  return {memory,finance,run,plan,cash,bank,food,salary,budgetInput,goalInput,expense};
}
describe("transactional category budgets and savings",()=>{
  it("creates, edits, renews and archives periods while rejecting overlaps",async()=>{
    const f=await fixture(), first=await f.run(f.budgetInput);
    await expect(f.run(f.budgetInput)).rejects.toThrow(/overlapping/);
    await f.run({...f.budgetInput,action:"budget.update",id:first.id,version:0,limit:"3500"});
    const next=await f.run({action:"budget.renew",id:first.id,version:1});
    expect(f.memory.state().budgets.find(row=>row.id===next.id)).toMatchObject({startDate:"2026-11-01",endDate:"2026-11-30",limitCentavos:"350000"});
    await f.run({action:"budget.archive",id:first.id,version:1}); expect(f.memory.state().budgets[0].archivedAt).not.toBeNull();
  });
  it("persists each threshold once despite repeated crossings and dismissal",async()=>{
    const f=await fixture(); await f.run(f.budgetInput); const expense=await f.expense("1500");
    expect(f.memory.state().warnings.map(row=>row.threshold)).toEqual([50]);
    const warning=f.memory.state().warnings[0]; await f.run({action:"warning.dismiss",id:warning.id});
    await f.finance({action:"transaction.update",id:expense.id,version:0,type:"EXPENSE",walletId:f.cash,categoryId:f.food,amount:"100",occurredAt:today});
    await f.finance({action:"transaction.update",id:expense.id,version:1,type:"EXPENSE",walletId:f.cash,categoryId:f.food,amount:"1500",occurredAt:today});
    expect(f.memory.state().warnings).toHaveLength(1); expect(f.memory.state().warnings[0].dismissedAt).not.toBeNull();
  });
  it("supports warning opt-out and category reassignment without changing transactions",async()=>{
    const f=await fixture(), b=await f.run({...f.budgetInput,notificationsEnabled:false}); await f.expense("2800"); expect(f.memory.state().warnings).toHaveLength(0);
    const other=(await f.finance({action:"category.create",name:"Travel",isIncome:false})).id;
    await f.run({...f.budgetInput,action:"budget.update",id:b.id,version:0,categoryId:other});
    expect(f.memory.state().entries[0].categoryId).toBe(f.food); expect(f.memory.state().warnings).toHaveLength(0);
    await expect(f.run({...f.budgetInput,categoryId:f.salary})).rejects.toThrow(/expense categories/);
  });
  it("allocates and withdraws reservations without creating money or deducting twice",async()=>{
    const f=await fixture(), g=await f.run(f.goalInput);
    await f.plan({action:"cycle.create",name:"Daily",startDate:today,endDate:"2026-10-20",walletIds:[f.cash]});
    await f.run({action:"goal.allocate",id:g.id,version:0,walletId:f.cash,amount:"600"});
    const guide=await f.memory.repository.transaction(ownerA,async tx=>budgetGuide((await tx.activeCycle())!,await tx.wallets(),await tx.reservations(),today));
    expect(guide.reservedCentavos).toBe("60000"); expect(guide.eligibleCentavos).toBe("500000"); expect(f.memory.state().entries).toHaveLength(0);
    await f.run({action:"goal.withdraw",id:g.id,version:1,walletId:f.cash,amount:"200"});
    expect(goalFunded(g.id,f.memory.state().reservations)).toBe(40000n); expect(f.memory.state().contributions.map(row=>row.direction)).toEqual(["ALLOCATE","WITHDRAW"]);
    expect(f.memory.state().wallets.find(row=>row.id===f.cash)?.openingBalanceCentavos).toBe(500000n);
  });
  it("reuses one goal/wallet reservation after a full withdrawal",async()=>{
    const f=await fixture(),g=await f.run(f.goalInput);
    await f.run({action:"goal.allocate",id:g.id,version:0,walletId:f.cash,amount:"200"});
    await f.run({action:"goal.withdraw",id:g.id,version:1,walletId:f.cash,amount:"200"});
    expect(goalFunded(g.id,f.memory.state().reservations)).toBe(0n);
    await f.run({action:"goal.allocate",id:g.id,version:2,walletId:f.cash,amount:"100"});
    expect(f.memory.state().reservations).toHaveLength(1); expect(goalFunded(g.id,f.memory.state().reservations)).toBe(10000n);
  });
  it("completes only a funded goal, retains protection and reopens on withdrawal",async()=>{
    const f=await fixture(),g=await f.run(f.goalInput);
    await expect(f.run({action:"goal.complete",id:g.id,version:0})).rejects.toThrow(/full target/);
    await f.run({action:"goal.allocate",id:g.id,version:0,walletId:f.bank,amount:"1000"});
    await f.run({action:"goal.complete",id:g.id,version:1}); expect(f.memory.state().goals[0].completedAt).not.toBeNull();
    await expect(f.run({action:"goal.archive",id:g.id,version:2})).rejects.toThrow(/Withdraw/);
    await f.run({action:"goal.withdraw",id:g.id,version:2,walletId:f.bank,amount:"1000"}); expect(f.memory.state().goals[0].completedAt).toBeNull();
    await f.run({action:"goal.archive",id:g.id,version:3}); await f.run({action:"goal.restore",id:g.id,version:4}); expect(f.memory.state().goals[0].archivedAt).toBeNull();
  });
  it("guards linked reservations from generic edits and blocks spending protected savings",async()=>{
    const f=await fixture(),g=await f.run(f.goalInput); await f.run({action:"goal.allocate",id:g.id,version:0,walletId:f.cash,amount:"1000"});
    const r=f.memory.state().reservations[0]; await expect(f.plan({action:"reservation.release",id:r.id,version:r.version})).rejects.toThrow(/Savings/);
    await expect(f.expense("4500")).rejects.toThrow(/reserved/);
    await expect(f.run({action:"goal.withdraw",id:g.id,version:1,walletId:f.bank,amount:"1"})).rejects.toThrow(/Withdraw/);
  });
  it("serializes concurrent allocations across different goals sharing a wallet",async()=>{
    const f=await fixture(),a=await f.run({...f.goalInput,target:"1000"}),b=await f.run({...f.goalInput,name:"Phone",target:"1000"});
    const results=await Promise.allSettled([f.run({action:"goal.allocate",id:a.id,version:0,walletId:f.bank,amount:"600"}),f.run({action:"goal.allocate",id:b.id,version:0,walletId:f.bank,amount:"600"})]);
    expect(results.filter(row=>row.status==="fulfilled")).toHaveLength(1); expect(f.memory.state().contributions).toHaveLength(1);
  });
  it("counts ordinary Phase 4 reservations when funding goals and rejects foreign funding wallets",async()=>{
    const f=await fixture(),g=await f.run(f.goalInput);await f.plan({action:"reservation.create",name:"Rent",walletId:f.bank,amount:"600",fundedAmount:"600"});
    await expect(f.run({action:"goal.allocate",id:g.id,version:0,walletId:f.bank,amount:"500"})).rejects.toThrow(/unreserved/);
    const foreign=(await f.finance({action:"wallet.create",name:"Foreign cash",type:"CASH",openingBalance:"1000",includeInSpendable:true},ownerB)).id;
    await expect(f.run({action:"goal.allocate",id:g.id,version:0,walletId:foreign,amount:"1"})).rejects.toThrow(/active wallets/);
  });
  it("binds retries to one contribution and rejects stale versions or changed payloads",async()=>{
    const f=await fixture(),g=await f.run(f.goalInput),key=randomUUID(),input={action:"goal.allocate",id:g.id,version:0,walletId:f.cash,amount:"100",key};
    const first=await f.run(input); expect(await f.run(input)).toEqual(first); expect(f.memory.state().contributions).toHaveLength(1);
    await expect(f.run({...input,amount:"200"})).rejects.toThrow(/key/);
    await expect(f.run({...input,key:randomUUID()})).rejects.toThrow(/changed/);
  });
  it("rolls back reservation, goal, replay and audits if contribution persistence fails",async()=>{
    const f=await fixture(),g=await f.run(f.goalInput),before=structuredClone(f.memory.state()); f.memory.failContributions();
    await expect(f.run({action:"goal.allocate",id:g.id,version:0,walletId:f.cash,amount:"100"})).rejects.toThrow(/contribution failure/); expect(f.memory.state()).toEqual(before);
  });
  it("rejects cross-account budgets, goals, wallets, warnings and supplied userId",async()=>{
    const f=await fixture(),b=await f.run(f.budgetInput),g=await f.run(f.goalInput); await f.expense("1500");
    for (const input of [{action:"budget.archive",id:b.id,version:0},{action:"goal.allocate",id:g.id,version:0,walletId:f.cash,amount:"1"},{action:"warning.dismiss",id:f.memory.state().warnings[0].id},{...f.budgetInput,userId:ownerA}]) await expect(f.run(input,ownerB)).rejects.toThrow();
    await expect(f.run(f.goalInput,null)).rejects.toMatchObject({status:401});
  });
});
