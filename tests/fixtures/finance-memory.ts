import { randomUUID } from "node:crypto";
import { assertTimeline, calculateBalance, FinanceError, type WalletRecord, type CategoryRecord, type EntryRecord, type MutationResult } from "../../src/features/finance/domain.ts";
import { reservedFor, type CycleView, type ReservationView } from "../../src/features/planning/domain.ts";
import type { TargetTransaction } from "../../src/features/targets/engine.ts";
import { reachedThresholds, type CategoryBudgetView, type GoalView, type ContributionView, type WarningView } from "../../src/features/targets/domain.ts";

import type { BillTransaction } from "../../src/features/bills/engine.ts";
import { occurrenceDates, type BillView,type OccurrenceView,type PaymentView } from "../../src/features/bills/domain.ts";
import type { NoticeTransaction } from "../../src/features/notifications/engine.ts";
import { billNotice,type NoticeView,type NoticePreferences } from "../../src/features/notifications/domain.ts";
export const ownerA = "10000000-0000-4000-8000-000000000001";
export const ownerB = "10000000-0000-4000-8000-000000000002";
export function memoryFinance() {
  type State = { bills:BillView[]; occurrences:OccurrenceView[]; payments:PaymentView[]; notices:NoticeView[]; preferences:Record<string,NoticePreferences>; wallets: WalletRecord[]; categories: CategoryRecord[]; entries: EntryRecord[]; cycles: CycleView[]; reservations: ReservationView[]; budgets: CategoryBudgetView[]; goals: GoalView[]; contributions: ContributionView[]; warnings: WarningView[]; operations: Array<{ userId: string; key: string; requestHash: string; result: MutationResult }>; audits: Array<{ userId: string; entityId: string; action: string; before: unknown; after: unknown }> };
  let state: State = { bills:[],occurrences:[],payments:[],notices:[],preferences:{}, wallets: [], categories: [], entries: [], cycles: [], reservations: [], budgets: [], goals: [], contributions: [], warnings: [], operations: [], audits: [] };
  for (const userId of [ownerA, ownerB]) for (const isIncome of [false, true]) state.categories.push({ id: randomUUID(), userId, name: isIncome ? "Salary" : "Food", isIncome, archivedAt: null, icon: "tag", color: "green", version: 0 });
  let queue = Promise.resolve();
  let failSave = false;
  let failContribution = false;
  const repository: {transaction<T>(owner:string,work:(tx:TargetTransaction & BillTransaction & NoticeTransaction)=>Promise<T>):Promise<T>} = {
    async transaction(owner, work) {
      const previous = queue; let release!: () => void;
      queue = new Promise<void>(resolve => { release = resolve; }); await previous;
      const next = structuredClone(state);
      const syncWarnings = async () => {
        for (const budget of next.budgets.filter(row => row.userId === owner && !row.archivedAt && row.notificationsEnabled)) {
          const spent = next.entries.filter(row => row.userId === owner && row.type === "EXPENSE" && !row.deletedAt && row.categoryId === budget.categoryId && row.occurredAt >= budget.startDate && row.occurredAt <= budget.endDate).reduce((sum, row) => sum + row.amountCentavos, 0n);
          for (const threshold of reachedThresholds(spent, BigInt(budget.limitCentavos), budget.thresholds)) if (!next.warnings.some(row => row.budgetId === budget.id && row.periodStart === budget.startDate && row.periodEnd === budget.endDate && row.threshold === threshold)) next.warnings.push({ id: randomUUID(), userId: owner, budgetId: budget.id, periodStart: budget.startDate, periodEnd: budget.endDate, threshold, dismissedAt: null });
        }
      };
      try {
        const result = await work({
          isBillPayment:async id=>next.payments.some(row=>row.userId===owner&&row.transactionId===id),
          bills:async()=>next.bills.filter(row=>row.userId===owner&&!row.archivedAt),
          bill:async id=>next.bills.find(row=>row.id===id&&row.userId===owner)??null,
          saveBill:async(row,create)=>{if(create)next.bills.push(row);else next.bills=next.bills.map(old=>old.id===row.id&&old.userId===owner?row:old);},
          editFuture:async(before,after,today)=>{const dates=occurrenceDates(after,today);next.occurrences=next.occurrences.map(row=>{if(row.userId!==owner||row.billId!==after.id||row.dueDate<today||row.skippedAt||next.payments.some(p=>p.occurrenceId===row.id&&!p.reversedAt))return row;const matches=dates.includes(row.dueDate);return {...row,...(matches?{name:after.name,amountCentavos:after.amountCentavos,categoryId:after.categoryId,preferredWalletId:after.preferredWalletId,note:after.note}:{}),cancelledAt:matches?null:new Date().toISOString(),version:row.version+1};});},
          occurrence:async id=>next.occurrences.find(row=>row.id===id&&row.userId===owner)??null,
          saveOccurrence:async row=>{next.occurrences=next.occurrences.map(old=>old.id===row.id&&old.userId===owner?row:old);},
          activePayment:async id=>next.payments.find(row=>row.occurrenceId===id&&row.userId===owner&&!row.reversedAt)??null,
          payment:async id=>next.payments.find(row=>row.id===id&&row.userId===owner)??null,
          savePayment:async(row,create)=>{if(failContribution)throw new Error("simulated payment failure");if(create)next.payments.push(row);else next.payments=next.payments.map(old=>old.id===row.id&&old.userId===owner?row:old);},
          reservationBill:async id=>next.bills.find(row=>row.userId===owner&&row.reservationId===id)??null,
          sync:async today=>{for(const bill of next.bills.filter(row=>row.userId===owner&&!row.archivedAt))for(const dueDate of occurrenceDates(bill,today))if(!next.occurrences.some(row=>row.billId===bill.id&&row.dueDate===dueDate))next.occurrences.push({id:randomUUID(),userId:owner,billId:bill.id,dueDate,name:bill.name,amountCentavos:bill.amountCentavos,categoryId:bill.categoryId,preferredWalletId:bill.preferredWalletId,note:bill.note,skippedAt:null,cancelledAt:null,version:0});for(const row of next.occurrences.filter(row=>row.userId===owner&&!row.cancelledAt&&!row.skippedAt&&!next.payments.some(p=>p.occurrenceId===row.id&&!p.reversedAt))){const bill=next.bills.find(b=>b.id===row.billId)!;const draft=billNotice({...row,reminderDays:bill.reminderDays,remindersEnabled:!bill.archivedAt&&bill.remindersEnabled},today);if(draft&&!next.notices.some(n=>n.userId===owner&&n.key===draft.key))next.notices.push({...draft,id:randomUUID(),userId:owner,readAt:null,resolvedAt:null,createdAt:new Date().toISOString()});}},
          notice:async id=>next.notices.find(row=>row.id===id&&row.userId===owner)??null,
          read:async id=>{next.notices=next.notices.map(row=>row.userId===owner&&(!id||row.id===id)?{...row,readAt:new Date().toISOString()}:row);},
          preferences:async()=>next.preferences[owner]??{billNotifications:true,budgetNotifications:true,milestoneNotifications:true},
          savePreferences:async row=>{next.preferences[owner]=row;},
          wallet: async id => next.wallets.find(row => row.id === id && row.userId === owner) ?? null,
          category: async id => next.categories.find(row => row.id === id && row.userId === owner) ?? null,
          entry: async id => next.entries.find(row => row.id === id && row.userId === owner) ?? null,
          balance: async id => calculateBalance(next.wallets.find(row => row.id === id && row.userId === owner)!, next.entries.filter(row => row.userId === owner)),
          reserved: async id => reservedFor(id, next.reservations.filter(row => row.userId === owner)),
          assertSolvent: async ids => { for (const id of ids) { const wallet = next.wallets.find(row => row.id === id && row.userId === owner)!; const entries = next.entries.filter(row => row.userId === owner); assertTimeline(wallet, entries); const held = reservedFor(id, next.reservations.filter(row => row.userId === owner)); if (held > 0n && calculateBalance(wallet, entries) < held) throw new FinanceError("This change would use reserved funds."); } await syncWarnings(); },
          budgets: async () => next.budgets.filter(row => row.userId === owner && !row.archivedAt),
          budget: async id => next.budgets.find(row => row.id === id && row.userId === owner) ?? null,
          saveBudget: async (row, create) => { if (failSave) throw new Error("simulated DB failure"); if (create) next.budgets.push(row); else next.budgets = next.budgets.map(old => old.id === row.id && old.userId === owner ? row : old); },
          goals: async () => next.goals.filter(row => row.userId === owner && !row.archivedAt),
          goal: async id => next.goals.find(row => row.id === id && row.userId === owner) ?? null,
          saveGoal: async (row, create) => { if (failSave) throw new Error("simulated DB failure"); if (create) next.goals.push(row); else next.goals = next.goals.map(old => old.id === row.id && old.userId === owner ? row : old); },
          goalReservations: async goalId => next.reservations.filter(row => row.goalId === goalId && row.userId === owner),
          saveContribution: async row => { if (failContribution) throw new Error("simulated contribution failure"); next.contributions.push(row); },
          warning: async id => next.warnings.find(row => row.id === id && row.userId === owner) ?? null,
          dismissWarning: async id => { next.warnings = next.warnings.map(row => row.id === id && row.userId === owner ? { ...row, dismissedAt: new Date().toISOString() } : row); },
          syncWarnings,
          wallets: async () => next.wallets.filter(row => row.userId === owner).map(row => ({ ...row, balanceCentavos: calculateBalance(row, next.entries.filter(entry => entry.userId === owner)).toString() })),
          activeCycle: async () => next.cycles.find(row => row.userId === owner && !row.closedAt) ?? null,
          cycle: async id => next.cycles.find(row => row.id === id && row.userId === owner) ?? null,
          saveCycle: async (row, create) => { if (failSave) throw new Error("simulated DB failure"); if (create) next.cycles.push(row); else next.cycles = next.cycles.map(old => old.id === row.id && old.userId === owner ? row : old); },
          reservations: async () => next.reservations.filter(row => row.userId === owner && !row.releasedAt),
          reservation: async id => next.reservations.find(row => row.id === id && row.userId === owner) ?? null,
          saveReservation: async (row, create) => { if (failSave) throw new Error("simulated DB failure"); if (create) next.reservations.push(row); else next.reservations = next.reservations.map(old => old.id === row.id && old.userId === owner ? row : old); },
          saveWallet: async (row, create) => { if (create) next.wallets.push(row); else next.wallets = next.wallets.map(old => old.id === row.id && old.userId === owner ? row : old); },
          saveCategory: async (row, create) => { if (create) next.categories.push(row); else next.categories = next.categories.map(old => old.id === row.id && old.userId === owner ? row : old); },
          saveEntry: async (row, create) => { if (failSave) throw new Error("simulated DB failure"); if (create) next.entries.push(row); else next.entries = next.entries.map(old => old.id === row.id && old.userId === owner ? row : old); },
          audit: async (entityId, action, before, after) => { next.audits.push({ userId: owner, entityId, action, before, after }); },
          operation: async key => next.operations.find(row => row.userId === owner && row.key === key) ?? null,
          saveOperation: async (key, requestHash, result) => { next.operations.push({ userId: owner, key, requestHash, result }); },
        });
        state = next; return result;
      } finally { release(); }
    },
  };
  return { repository, state: () => state, fail: () => { failSave = true; }, failContributions: () => { failContribution = true; } };
}

