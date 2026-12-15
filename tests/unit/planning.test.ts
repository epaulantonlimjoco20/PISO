import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { budgetGuide, cycleDays, simulatePurchase, validateSimulation, type CycleView, type PlanningWallet, type ReservationView } from "@/features/planning/domain";
import { localToday } from "@/features/finance/domain";
import { executePlanning } from "@/features/planning/engine";
import { executeFinance } from "@/features/finance/engine";
import { memoryFinance, ownerA, ownerB } from "../fixtures/finance-memory";

const today = "2026-10-17";
const wallet: PlanningWallet = { id: "cash", name: "Cash", balanceCentavos: "100001", includeInSpendable: true, archivedAt: null };
const cycle: CycleView = { id: "cycle", userId: ownerA, name: "Allowance", startDate: today, endDate: "2026-10-19", walletIds: [wallet.id], closedAt: null, closingSnapshot: null, version: 0 };
const reservation: ReservationView = { id: "rent", userId: ownerA, walletId: wallet.id, name: "Rent", amountCentavos: "60000", fundedCentavos: "40000", dueDate: null, note: "", releasedAt: null, version: 0 };

describe("exact daily guide and purchase calculations", () => {
  it("subtracts funded amounts once and floors the daily guide to centavos", () => {
    expect(budgetGuide(cycle, [wallet], [reservation], today)).toMatchObject({ eligibleCentavos: "100001", reservedCentavos: "40000", availableCentavos: "60001", dailyCentavos: "20000", remainingDays: 3 });
  });
  it("shows zero funds without inventing income or a daily allowance", () => {
    expect(budgetGuide(cycle, [{ ...wallet, balanceCentavos: "40000" }], [reservation], today).dailyCentavos).toBe("0");
    expect(budgetGuide(cycle, [{ ...wallet, balanceCentavos: "0" }], [], today).availableCentavos).toBe("0");
  });
  it("preserves a negative shortfall and rounds it downward", () => {
    expect(budgetGuide(cycle, [{ ...wallet, balanceCentavos: "39999" }], [reservation], today)).toMatchObject({ status: "SHORTFALL", availableCentavos: "-1", dailyCentavos: "-1" });
  });
  it("includes the final day, and never divides by zero for expired cycles", () => {
    expect(budgetGuide(cycle, [wallet], [], "2026-10-19")).toMatchObject({ remainingDays: 1, dailyCentavos: "100001" });
    expect(budgetGuide(cycle, [wallet], [], "2026-10-20")).toMatchObject({ status: "EXPIRED", remainingDays: 0, dailyCentavos: null, elapsedDays: 3 });
  });
  it("handles upcoming cycles and invalid or excessive calendar periods", () => {
    expect(budgetGuide(cycle, [wallet], [], "2026-10-16")).toMatchObject({ status: "UPCOMING", remainingDays: 3, dailyCentavos: null });
    expect(() => cycleDays("2026-02-30", today, today)).toThrow();
    expect(() => cycleDays("2026-10-18", today, today)).toThrow();
    expect(() => cycleDays(today, "2028-10-17", today)).toThrow();
  });
  it("uses configured timezone calendar dates across UTC midnight", () => {
    expect(localToday(new Date("2026-10-17T15:59:59Z"), "Asia/Manila")).toBe(today);
    expect(localToday(new Date("2026-10-17T16:00:00Z"), "Asia/Manila")).toBe("2026-10-18");
    expect(cycleDays("2026-03-07", "2026-03-09", "2026-03-08").remainingDays).toBe(2);
  });
  it("excludes unselected, archived and spending-ineligible wallets and their reservations", () => {
    for (const excluded of [{ ...wallet, archivedAt: today }, { ...wallet, includeInSpendable: false }, { ...wallet, id: "unselected" }]) expect(budgetGuide(cycle, [excluded], [reservation], today)).toMatchObject({ status: "NO_WALLETS", eligibleCentavos: "0", reservedCentavos: "0", dailyCentavos: null });
  });
  it("ignores released reservations and keeps closed snapshots stable", () => {
    expect(budgetGuide(cycle, [wallet], [{ ...reservation, releasedAt: today }], today).reservedCentavos).toBe("0");
    const snapshot = budgetGuide(cycle, [wallet], [reservation], today);
    expect(budgetGuide({ ...cycle, closedAt: today, closingSnapshot: snapshot }, [], [], "2026-11-01")).toEqual({ ...snapshot, status: "CLOSED" });
  });
  it.each([["100", "FITS"], ["400", "REDUCES_FLEXIBILITY"], ["700", "USES_RESERVED"], ["1001", "EXCEEDS_BALANCE"]])("describes a %s peso purchase as %s without mutating records", (price, outcome) => {
    const before = structuredClone({ wallet, reservation, cycle });
    const result = simulatePurchase({ name: "Shoes", price, walletId: wallet.id, purchaseDate: today }, [wallet], [reservation], cycle, today);
    expect(result.outcome).toBe(outcome); expect({ wallet, reservation, cycle }).toEqual(before);
  });
  it("uses the selected wallet rather than pooled funds and shows exact revised spending", () => {
    expect(simulatePurchase({ name: "Lunch", price: "100", walletId: wallet.id, purchaseDate: today }, [wallet], [reservation], cycle, today)).toMatchObject({ walletAfterCentavos: "90001", availableAfterCentavos: "50001", revisedDailyCentavos: "16667", affectsCycle: true });
    expect(simulatePurchase({ name: "Shoes", price: "1001", walletId: wallet.id, purchaseDate: today }, [wallet, { ...wallet, id: "bank", balanceCentavos: "99999999" }], [], cycle, today).canCover).toBe(false);
  });
  it("does not change a cycle for an excluded wallet and handles purchases after expiry", () => {
    const input = { name: "Lunch", price: "100", walletId: wallet.id, purchaseDate: "2026-10-20" };
    expect(simulatePurchase(input, [wallet], [], cycle, today).revisedDailyCentavos).toBeNull();
    expect(simulatePurchase({ ...input, purchaseDate: today }, [{ ...wallet, includeInSpendable: false }], [], cycle, today)).toMatchObject({ affectsCycle: false, revisedDailyCentavos: null });
    expect(simulatePurchase({ ...input, purchaseDate: today }, [wallet], [], null, today).revisedDailyCentavos).toBeNull();
  });
  it("validates price, dates and ownership-related wallet selection", () => {
    for (const price of ["0", "-1", "NaN", "Infinity", "1.001", "10000000000000"]) expect(() => validateSimulation({ name: "Test", price, walletId: wallet.id }, today)).toThrow();
    expect(() => validateSimulation({ name: "Test", price: "1", walletId: wallet.id, purchaseDate: "2026-10-16" }, today)).toThrow();
    expect(() => simulatePurchase({ name: "Test", price: "1", walletId: "foreign", purchaseDate: today }, [wallet], [], null, today)).toThrow(/Wallet/);
  });
});

async function fixture() {
  const memory = memoryFinance();
  const finance = (input: Record<string, unknown>, owner = ownerA) => executeFinance(memory.repository, owner, { key: randomUUID(), ...input }, today);
  const run = (input: Record<string, unknown>, owner: string | null = ownerA) => executePlanning(memory.repository, owner, { key: randomUUID(), ...input }, today);
  const cash = (await finance({ action: "wallet.create", name: "Cash", type: "CASH", openingBalance: "1000", includeInSpendable: true })).id;
  const bank = (await finance({ action: "wallet.create", name: "Bank", type: "BANK", openingBalance: "500", includeInSpendable: true })).id;
  const createCycle = { action: "cycle.create", name: "Payday", startDate: today, endDate: "2026-10-19", walletIds: [cash] };
  const reserve = { action: "reservation.create", name: "Rent", walletId: cash, amount: "800", fundedAmount: "600" };
  const expenseCategory = memory.state().categories.find(row => row.userId === ownerA && !row.isIncome)!.id;
  return { memory, finance, run, cash, bank, createCycle, reserve, expenseCategory };
}
describe("owned transactional planning workflow", () => {
  it("creates, edits, closes and restarts cycles without cloning reservations", async () => {
    const f = await fixture(); const first = await f.run(f.createCycle); await f.run(f.reserve);
    await expect(f.run(f.createCycle)).rejects.toThrow(/existing/);
    await f.run({ ...f.createCycle, action: "cycle.update", id: first.id, version: 0, walletIds: [f.cash, f.bank] });
    const second = await f.run({ ...f.createCycle, action: "cycle.restart", id: first.id, version: 1 });
    expect(f.memory.state().cycles[0]).toMatchObject({ closedAt: expect.any(String), closingSnapshot: { availableCentavos: "90000" } });
    expect(f.memory.state().reservations).toHaveLength(1); expect(f.memory.state().entries).toHaveLength(0);
    await f.run({ action: "cycle.close", id: second.id, version: 0 }); expect(f.memory.state().cycles.filter(row => !row.closedAt)).toHaveLength(0);
  });
  it("rolls back a failed restart including its attempted closure", async () => {
    const f = await fixture(); const result = await f.run(f.createCycle);
    await expect(f.run({ ...f.createCycle, action: "cycle.restart", id: result.id, version: 0, walletIds: [randomUUID()] })).rejects.toThrow();
    expect(f.memory.state().cycles[0].closedAt).toBeNull();
  });
  it("updates and releases partial funding without changing actual balances", async () => {
    const f = await fixture(); const result = await f.run(f.reserve);
    await f.run({ ...f.reserve, action: "reservation.update", id: result.id, version: 0, fundedAmount: "200", walletId: f.bank });
    await f.run({ action: "reservation.release", id: result.id, version: 1 });
    expect(f.memory.state().reservations[0].releasedAt).not.toBeNull(); expect(f.memory.state().entries).toHaveLength(0); expect(f.memory.state().wallets.find(row => row.id === f.cash)?.openingBalanceCentavos).toBe(100000n);
    await expect(f.run({ action: "reservation.release", id: result.id, version: 2 })).rejects.toThrow(/already/);
  });
  it("serializes competing funding attempts so the same money cannot be reserved twice", async () => {
    const f = await fixture(); const results = await Promise.allSettled([f.run(f.reserve), f.run(f.reserve)]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1); expect(f.memory.state().reservations).toHaveLength(1);
  });
  it("serializes reservation versus expense and protects funded money afterwards", async () => {
    const f = await fixture();
    const expense = { action: "transaction.create", type: "EXPENSE", amount: "600", walletId: f.cash, categoryId: f.expenseCategory, occurredAt: today };
    const results = await Promise.allSettled([f.run(f.reserve), f.finance(expense)]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    await expect(f.finance({ action: "transaction.create", type: "TRANSFER", amount: "500", walletId: f.cash, destinationWalletId: f.bank, occurredAt: today })).rejects.toThrow(/reserved/);
    await expect(f.finance({ action: "reconcile", walletId: f.cash, expectedBalanceCentavos: "100000", targetBalance: "500" })).rejects.toThrow(/reserved/);
    await expect(f.finance({ action: "wallet.archive", id: f.cash, version: 0 })).rejects.toThrow(/reservations/);
  });
  it("replays duplicate reservation requests and rejects changed-payload replays and stale updates", async () => {
    const f = await fixture(), key = randomUUID(); const first = await f.run({ ...f.reserve, key });
    expect(await f.run({ ...f.reserve, key })).toEqual(first); expect(f.memory.state().reservations).toHaveLength(1);
    await expect(f.run({ ...f.reserve, key, fundedAmount: "100" })).rejects.toThrow(/key/);
    await expect(f.run({ ...f.reserve, action: "reservation.update", id: first.id, version: 3 })).rejects.toThrow(/changed/);
  });
  it("rejects foreign wallets, cycles and reservations and ignores browser userId", async () => {
    const f = await fixture(); const c = await f.run(f.createCycle); const r = await f.run(f.reserve);
    await expect(f.run({ ...f.reserve, userId: ownerA }, ownerB)).rejects.toThrow();
    await expect(f.run({ ...f.createCycle, userId: ownerA }, ownerB)).rejects.toThrow();
    await expect(f.run({ action: "cycle.close", id: c.id, version: 0 }, ownerB)).rejects.toThrow(/not found/);
    await expect(f.run({ action: "reservation.release", id: r.id, version: 0 }, ownerB)).rejects.toThrow(/not found/);
    await expect(f.run(f.reserve, null)).rejects.toMatchObject({ status: 401 });
  });
  it("rejects invalid funding, duplicate wallet selections and spending-excluded wallets", async () => {
    const f = await fixture();
    await expect(f.run({ ...f.reserve, fundedAmount: "900" })).rejects.toThrow(/exceed/);
    await expect(f.run({ ...f.createCycle, walletIds: [f.cash, f.cash] })).rejects.toThrow(/different/);
    await f.finance({ action: "wallet.update", id: f.cash, version: 0, name: "Cash", type: "CASH", includeInSpendable: false });
    await expect(f.run(f.createCycle)).rejects.toThrow(/active wallets/);
  });
  it("reflects backdated expenses in eligible funds without subtracting them twice", async () => {
    const f = await fixture(); await f.run(f.createCycle); await f.run(f.reserve);
    await f.finance({ action: "transaction.create", type: "EXPENSE", amount: "100", walletId: f.cash, categoryId: f.expenseCategory, occurredAt: "2026-10-16" });
    const guide = await f.memory.repository.transaction(ownerA, async tx => budgetGuide((await tx.activeCycle())!, await tx.wallets(), await tx.reservations(), today));
    expect(guide).toMatchObject({ eligibleCentavos: "90000", availableCentavos: "30000", dailyCentavos: "10000" });
  });
  it("rejects removing or moving income that funds an active reservation", async () => {
    const f = await fixture(); const categoryId = f.memory.state().categories.find(row => row.userId === ownerA && row.isIncome)!.id;
    const income = await f.finance({ action: "transaction.create", type: "INCOME", amount: "500", walletId: f.cash, categoryId, occurredAt: today });
    await f.run({ ...f.reserve, amount: "1500", fundedAmount: "1200" });
    await expect(f.finance({ action: "transaction.delete", id: income.id, version: 0 })).rejects.toThrow(/reserved/);
    await expect(f.finance({ action: "transaction.update", id: income.id, version: 0, type: "INCOME", amount: "500", walletId: f.bank, categoryId, occurredAt: today })).rejects.toThrow(/reserved/);
    expect(f.memory.state().entries[0]).toMatchObject({ deletedAt: null, walletId: f.cash, version: 0 });
  });
  it("rejects moving a funded reservation into an insufficient wallet without releasing the old protection", async () => {
    const f = await fixture(); const result = await f.run(f.reserve);
    await expect(f.run({ ...f.reserve, action: "reservation.update", id: result.id, version: 0, walletId: f.bank })).rejects.toThrow(/unreserved/);
    expect(f.memory.state().reservations[0]).toMatchObject({ walletId: f.cash, fundedCentavos: "60000", version: 0 });
    await f.run({ ...f.reserve, action: "reservation.update", id: result.id, version: 0, fundedAmount: "700" });
    expect(f.memory.state().reservations[0].fundedCentavos).toBe("70000");
  });
});
