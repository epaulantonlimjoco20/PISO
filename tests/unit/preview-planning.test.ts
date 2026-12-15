import { describe, expect, it } from "vitest";
import { applyDemoAction, demoSnapshot, initialDemoState } from "@/features/preview/model";

describe("interactive preview accounting", () => {
  it("protects savings without creating money, and releases the same funds", () => {
    const initial = initialDemoState(), before = demoSnapshot(initial);
    const funded = applyDemoAction(initial, { type: "allocate", id: "goal-0", amount: "500.01", withdraw: false });
    const after = demoSnapshot(funded);
    expect(after.totals.total).toBe(before.totals.total);
    expect(after.totals.available).toBe(before.totals.available - 50001n);
    expect(funded.transactions).toEqual(initial.transactions);
    const released = applyDemoAction(funded, { type: "allocate", id: "goal-0", amount: "500.01", withdraw: true });
    expect(demoSnapshot(released).totals).toEqual(before.totals);
  });

  it("pays a bill exactly once without double deducting protected funds", () => {
    const initial = initialDemoState(), before = demoSnapshot(initial);
    const paid = applyDemoAction(initial, { type: "pay", id: "bill-0" });
    const after = demoSnapshot(paid);
    expect(after.totals.total).toBe(before.totals.total - 550000n);
    expect(after.totals.reservations).toBe(before.totals.reservations - 550000n);
    expect(after.totals.available).toBe(before.totals.available);
    expect(paid.transactions.filter(t => t.id === "payment-bill-0")).toHaveLength(1);
    expect(() => applyDemoAction(paid, { type: "pay", id: "bill-0" })).toThrow(/already paid/);
    expect(initial.bills[0].paid).toBe(false);
  });

  it("does not fund goals from another wallet or exceed their target", () => {
    const initial = initialDemoState();
    const state = applyDemoAction(initial, { type: "goal", id: "cash-goal", name: "Trip", amount: "5000", wallet: "Cash" });
    expect(() => applyDemoAction(state, { type: "allocate", id: "cash-goal", amount: "3000", withdraw: false })).toThrow(/unreserved/);
    expect(() => applyDemoAction(initial, { type: "allocate", id: "goal-0", amount: "2000.01", withdraw: true })).toThrow(/Release no more/);
    expect(() => applyDemoAction(initial, { type: "allocate", id: "goal-0", amount: "50000", withdraw: false })).toThrow(/remaining target/);
  });

  it("reserves new bills once and rejects invalid dates and insufficient source funds", () => {
    const state = initialDemoState(), before = demoSnapshot(state);
    const action = { type: "bill" as const, id: "new", name: "Phone", amount: "99.99", wallet: "Cash", dueDate: "2026-06-21" };
    const added = applyDemoAction(state, action);
    expect(demoSnapshot(added).totals.available).toBe(before.totals.available - 9999n);
    expect(demoSnapshot(added).totals.total).toBe(before.totals.total);
    expect(() => applyDemoAction(added, action)).toThrow(/already exists/);
    expect(() => applyDemoAction(state, { ...action, dueDate: "2026-06-31" })).toThrow();
    expect(() => applyDemoAction(state, { ...action, amount: "99999" })).toThrow(/unreserved/);
  });

  it("category limits and cycle edits never create reservations or income", () => {
    const initial = initialDemoState(), before = demoSnapshot(initial);
    const updated = applyDemoAction(applyDemoAction(initial, { type: "budget", name: "Food & Drinks", amount: "100" }), { type: "cycle", endDate: "2026-06-15" });
    const after = demoSnapshot(updated);
    expect(after.totals).toEqual(before.totals);
    expect(after.days).toBe(1);
    expect(after.budgets[0].spent).toBe(before.budgets[0].spent);
    expect(after.budgets[0].spent > after.budgets[0].limit).toBe(true);
    expect(() => applyDemoAction(initial, { type: "cycle", endDate: "2026-06-14" })).toThrow();
    expect(() => applyDemoAction(initial, { type: "budget", name: "Food & Drinks", amount: "0" })).toThrow();
    expect(demoSnapshot(initialDemoState()).totals).toEqual(before.totals);
  });
});
