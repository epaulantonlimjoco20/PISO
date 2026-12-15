/** In-memory synthetic demo. Never use this store for account records. */
import { previewBills, previewBudgets, previewGoals, previewTransactions, previewWallets } from "./data";
import { parseCentavos } from "@/lib/money";
import { cycleDays } from "@/features/planning/domain";

export const EXAMPLE_TODAY = "2026-06-15";
export type DemoTransaction = { id: string; name: string; category: string; wallet: string; date: string; type: "income" | "expense"; amount: bigint; note: string };
export type DemoBudget = { name: string; limit: bigint; tone: "green" | "lime" | "coral" };
export type DemoGoal = { id: string; name: string; target: bigint; allocated: bigint; label: string; wallet: string };
export type DemoBill = { id: string; name: string; dueDate: string; amount: bigint; wallet: string; paid: boolean };
export type DemoState = { transactions: DemoTransaction[]; budgets: DemoBudget[]; goals: DemoGoal[]; bills: DemoBill[]; endDate: string };
export type DemoAction =
  | { type: "budget"; name: string; amount: string }
  | { type: "cycle"; endDate: string }
  | { type: "goal"; id: string; name: string; amount: string; wallet: string }
  | { type: "allocate"; id: string; amount: string; withdraw: boolean }
  | { type: "bill"; id: string; name: string; amount: string; dueDate: string; wallet: string }
  | { type: "pay"; id: string };

export function initialDemoState(): DemoState {
  return {
    transactions: [...previewTransactions], budgets: previewBudgets.map(({ name, limit, tone }) => ({ name, limit, tone })),
    goals: previewGoals.map((goal, index) => ({ ...goal, id: `goal-${index}`, wallet: "BPI" })),
    bills: previewBills.map((bill, index) => ({ ...bill, id: `bill-${index}`, dueDate: `2026-06-${index ? "22" : "20"}`, wallet: "BPI", paid: false })),
    endDate: "2026-06-28",
  };
}

export function demoSnapshot(state: DemoState) {
  const wallets = previewWallets.map(wallet => ({ ...wallet, balance: state.transactions.filter(t => t.wallet === wallet.name).reduce<bigint>((sum, t) => sum + (t.type === "income" ? t.amount : -t.amount), wallet.opening) }));
  const reservedFor = (name: string) => state.bills.filter(b => !b.paid && b.wallet === name).reduce((s, b) => s + b.amount, 0n) + state.goals.filter(g => g.wallet === name).reduce((s, g) => s + g.allocated, 0n);
  const total = wallets.reduce((s, w) => s + w.balance, 0n);
  const eligible = wallets.filter(w => w.spendable).reduce((s, w) => s + w.balance, 0n);
  const reservations = wallets.filter(w => w.spendable).reduce((s, w) => s + reservedFor(w.name), 0n);
  const budgets = state.budgets.map(b => ({ ...b, spent: state.transactions.filter(t => t.type === "expense" && t.category === b.name).reduce((s, t) => s + t.amount, 0n) }));
  return { wallets, reservedFor, budgets, totals: { total, eligible, reservations, available: eligible - reservations }, days: cycleDays(EXAMPLE_TODAY, state.endDate, EXAMPLE_TODAY).remainingDays };
}

function name(value: string) {
  const clean = value.trim();
  if (!clean || clean.length > 80) throw new Error("Enter a name of up to 80 characters.");
  return clean;
}
function amount(value: string) {
  const result = parseCentavos(value);
  if (result <= 0n) throw new Error("Enter an amount greater than zero.");
  return result;
}

export function applyDemoAction(state: DemoState, action: DemoAction): DemoState {
  const snapshot = demoSnapshot(state);
  const source = (walletName: string, needed: bigint) => {
    const wallet = snapshot.wallets.find(w => w.name === walletName && w.spendable);
    if (!wallet) throw new Error("Choose a wallet included in spending.");
    if (wallet.balance - snapshot.reservedFor(wallet.name) < needed) throw new Error("This wallet does not have enough unreserved money.");
  };
  switch (action.type) {
    case "cycle": {
      cycleDays(EXAMPLE_TODAY, action.endDate, EXAMPLE_TODAY);
      if (action.endDate < EXAMPLE_TODAY) throw new Error("End the cycle on or after the example day, June 15, 2026.");
      return { ...state, endDate: action.endDate };
    }
    case "budget": {
      const label = name(action.name), limit = amount(action.amount);
      const budgets = state.budgets.some(b => b.name === label) ? state.budgets.map(b => b.name === label ? { ...b, limit } : b) : [...state.budgets, { name: label, limit, tone: "green" as const }];
      return { ...state, budgets };
    }
    case "goal": {
      const label = name(action.name), target = amount(action.amount);
      source(action.wallet, 0n);
      if (state.goals.some(g => g.id === action.id)) throw new Error("This goal already exists.");
      return { ...state, goals: [...state.goals, { id: action.id, name: label, label, target, allocated: 0n, wallet: action.wallet }] };
    }
    case "allocate": {
      const value = amount(action.amount), goal = state.goals.find(g => g.id === action.id);
      if (!goal) throw new Error("Choose an existing goal.");
      if (action.withdraw && value > goal.allocated) throw new Error("Release no more than the goal’s allocated amount.");
      if (!action.withdraw) {
        if (value > goal.target - goal.allocated) throw new Error("Allocate no more than the remaining target.");
        source(goal.wallet, value);
      }
      return { ...state, goals: state.goals.map(g => g.id === goal.id ? { ...g, allocated: g.allocated + (action.withdraw ? -value : value) } : g) };
    }
    case "bill": {
      const label = name(action.name), value = amount(action.amount);
      // Validate calendar dates independently of the cycle's maximum length.
      cycleDays(action.dueDate, action.dueDate, EXAMPLE_TODAY);
      if (action.dueDate < EXAMPLE_TODAY) throw new Error("Choose a due date on or after the example day.");
      source(action.wallet, value);
      if (state.bills.some(b => b.id === action.id)) throw new Error("This bill already exists.");
      return { ...state, bills: [...state.bills, { id: action.id, name: label, amount: value, dueDate: action.dueDate, wallet: action.wallet, paid: false }] };
    }
    case "pay": {
      const bill = state.bills.find(b => b.id === action.id);
      if (!bill || bill.paid) throw new Error("This bill is already paid or unavailable.");
      source(bill.wallet, 0n);
      return { ...state, bills: state.bills.map(b => b.id === bill.id ? { ...b, paid: true } : b), transactions: [{ id: `payment-${bill.id}`, name: bill.name, category: "Bills & Utilities", wallet: bill.wallet, date: EXAMPLE_TODAY, type: "expense", amount: bill.amount, note: "Sample bill payment" }, ...state.transactions] };
    }
  }
}
