import { beforeEach,it,expect,vi } from "vitest";
vi.mock("server-only",()=>({}));
const mocks=vi.hoisted(()=>({transaction:vi.fn(),seed:vi.fn(),budgets:vi.fn(),warnings:vi.fn(),categories:vi.fn(),preferences:vi.fn(),raw:vi.fn(),goal:vi.fn()}));
vi.mock("@/lib/db",()=>({getDb:()=>({$transaction:mocks.transaction})}));
vi.mock("@/features/finance/read",()=>({seedCategories:mocks.seed}));
import { categoryBudgetData,savingsDetail } from "@/features/targets/read";
const budget={id:"budget",userId:"owner",categoryId:"food",name:"Food",frequency:"MONTHLY",startDate:new Date("2026-10-01"),endDate:new Date("2026-10-31"),limitCentavos:300000n,thresholds:[50,75,90,100,101],notificationsEnabled:true,archivedAt:null,version:0,category:{name:"Food"}};
beforeEach(()=>{vi.resetAllMocks();mocks.transaction.mockImplementation(work=>work({categoryBudget:{findMany:mocks.budgets,count:async()=>1},budgetWarning:{findMany:mocks.warnings},category:{findMany:mocks.categories},userPreferences:{findUnique:mocks.preferences},$queryRaw:mocks.raw,savingsGoal:{findFirst:mocks.goal}}));mocks.budgets.mockResolvedValue([budget]);mocks.raw.mockResolvedValue([{id:"budget",spent:"280000"}]);mocks.categories.mockResolvedValue([]);mocks.preferences.mockResolvedValue({budgetNotifications:true});mocks.warnings.mockResolvedValue([{id:"warning",userId:"owner",budgetId:"budget",periodStart:budget.startDate,periodEnd:budget.endDate,threshold:90,dismissedAt:null}]);});
it("scopes paginated budgets, warning periods and categories inside one consistent owned snapshot",async()=>{
  const result=await categoryBudgetData("owner","2026-10-18","current",2);expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function),{isolationLevel:"RepeatableRead"});expect(mocks.budgets).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({userId:"owner",archivedAt:null}),skip:20,take:20}));expect(mocks.categories).toHaveBeenCalledWith(expect.objectContaining({where:{userId:"owner",isIncome:false}}));expect(mocks.warnings).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({userId:"owner",dismissedAt:null})}));expect(result.budgets[0]).toMatchObject({spentCentavos:"280000",remainingCentavos:"20000",warnings:[{id:"warning"}]});
});
it("suppresses alerts when account preferences disable them or spending falls below a recorded threshold",async()=>{
  mocks.preferences.mockResolvedValue({budgetNotifications:false});expect((await categoryBudgetData("owner","2026-10-18","current")).budgets[0].warnings).toEqual([]);
  mocks.preferences.mockResolvedValue({budgetNotifications:true});mocks.raw.mockResolvedValue([{id:"budget",spent:"100"}]);expect((await categoryBudgetData("owner","2026-10-18","current")).budgets[0].warnings).toEqual([]);
});
it("returns no goal detail before loading allocation history when the owned goal is absent",async()=>{
  mocks.goal.mockResolvedValue(null);expect(await savingsDetail("foreign","goal","2026-10-18")).toBeNull();expect(mocks.goal).toHaveBeenCalledWith(expect.objectContaining({where:{id:"goal",userId:"foreign"}}));expect(mocks.raw).not.toHaveBeenCalled();
});
