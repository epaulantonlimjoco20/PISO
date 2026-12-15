import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
vi.mock("next/navigation",()=>({useRouter:()=>({refresh:vi.fn(),push:vi.fn()})}));
import { CategoryBudgetForm, GoalForm, AllocationForm } from "@/features/targets/forms";
import { ReservationActions } from "@/features/planning/forms";
import type { GoalView } from "@/features/targets/domain";
const goal:GoalView={id:"10000000-0000-4000-8000-000000000001",userId:"owner",name:"Laptop",targetCentavos:"100000",targetDate:null,cadence:"MONTHLY",archivedAt:null,completedAt:null,version:0};
afterEach(()=>vi.unstubAllGlobals());
it("submits selected thresholds as numbers and the per-budget notification preference",async()=>{
  const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({id:"saved",message:"Saved"})});vi.stubGlobal("fetch",fetch);
  render(<CategoryBudgetForm categories={[{id:"food",name:"Food",archivedAt:null}]} today="2026-10-18" />);
  fireEvent.change(screen.getByLabelText("Budget name"),{target:{value:"Food"}});fireEvent.change(screen.getByLabelText("Spending limit (PHP)"),{target:{value:"3000"}});fireEvent.click(screen.getByLabelText("50% used"));fireEvent.click(screen.getByLabelText("Show in-app warnings for this budget"));fireEvent.click(screen.getByRole("button",{name:"Create category budget"}));await screen.findByRole("status");
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({thresholds:[75,90,100,101],notificationsEnabled:false,limit:"3000"});
});
it("creates a goal without allocating money and preserves input after recoverable errors",async()=>{
  const fetch=vi.fn().mockResolvedValue({ok:false,json:async()=>({error:"Check target",fields:{target:"Invalid amount"}})});vi.stubGlobal("fetch",fetch);render(<GoalForm initialName="Laptop" initialTarget="1000" />);
  fireEvent.click(screen.getByRole("button",{name:"Create savings goal"}));await screen.findByRole("alert");expect(screen.getByLabelText("Goal name")).toHaveValue("Laptop");expect(JSON.parse(fetch.mock.calls[0][1].body).action).toBe("goal.create");
});
it("requires explicit allocation confirmation and respects balance privacy",async()=>{
  const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({id:"saved",message:"Saved"})});vi.stubGlobal("fetch",fetch);
  render(<AllocationForm goal={goal} wallets={[{id:"cash",name:"Cash",balanceCentavos:"500000",availableCentavos:"400000",includeInSpendable:true,archivedAt:null}]} hideBalances />);
  expect(screen.queryByText("₱4,000.00")).not.toBeInTheDocument();fireEvent.change(screen.getByLabelText("Allocation amount (PHP)"),{target:{value:"100"}});fireEvent.click(screen.getByRole("button",{name:"Allocate to goal"}));expect(fetch).not.toHaveBeenCalled();fireEvent.click(screen.getByRole("checkbox"));fireEvent.click(screen.getByRole("button",{name:"Allocate to goal"}));await screen.findByRole("status");expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({action:"goal.allocate",walletId:"cash",amount:"100"});
});
it("routes linked savings reservations to goal management",()=>{
  render(<ReservationActions wallets={[]} reservations={[]} hideBalances={false} reservation={{id:"allocation",userId:"owner",walletId:"cash",goalId:goal.id,name:"Laptop",amountCentavos:"100",fundedCentavos:"100",dueDate:null,note:"",releasedAt:null,version:0}} />);
  expect(screen.getByRole("link",{name:"Manage savings allocation →"})).toHaveAttribute("href",`/app/savings/${goal.id}`);expect(screen.queryByRole("button",{name:"Release reservation"})).not.toBeInTheDocument();
});
