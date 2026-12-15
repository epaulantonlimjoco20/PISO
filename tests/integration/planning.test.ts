import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { getDb } from "@/lib/db";
import { executePlanning } from "@/features/planning/engine";
import { planningRepository } from "@/features/planning/repository";
import { planningData } from "@/features/planning/read";
import { simulatePurchase } from "@/features/planning/domain";
import { executeFinance } from "@/features/finance/engine";
import { financeRepository } from "@/features/finance/repository";

describe.skipIf(process.env.PISO_RUN_DB_TESTS !== "1" || !process.env.DATABASE_URL)("PostgreSQL planning and shared financial locks", () => {
  let owners: string[] = [], cash = "", category = "";
  const today = "2026-10-17";
  const run = (input: Record<string, unknown>, owner = owners[0]) => executePlanning(planningRepository, owner, { key: randomUUID(), ...input }, today);
  const finance = (input: Record<string, unknown>) => executeFinance(financeRepository, owners[0], { key: randomUUID(), ...input }, today);
  const reservation = () => ({ action: "reservation.create", name: "Rent", walletId: cash, amount: "800", fundedAmount: "600" });
  const cycle = () => ({ action: "cycle.create", name: "Payday", startDate: today, endDate: "2026-10-19", walletIds: [cash] });
  beforeEach(async () => {
    owners = [randomUUID(), randomUUID()];
    await getDb().user.createMany({ data: owners.map(id => ({ id, displayName: "Disposable planning fixture", onboardedAt: new Date() })) });
    cash = (await finance({ action: "wallet.create", name: "Cash", type: "CASH", openingBalance: "1000", includeInSpendable: true })).id;
    category = (await finance({ action: "category.create", name: "Food", isIncome: false })).id;
  });
  afterEach(async () => {
    const db = getDb(), where = { userId: { in: owners } };
    await db.budgetCycleWallet.deleteMany({ where }); await db.budgetCycle.deleteMany({ where }); await db.reservation.deleteMany({ where });
    await db.financialTransaction.deleteMany({ where }); await db.financialAudit.deleteMany({ where }); await db.financialOperation.deleteMany({ where });
    await db.user.deleteMany({ where: { id: { in: owners } } });
  });
  it("serializes two funding requests on real connections", async () => {
    const results = await Promise.allSettled([run(reservation()), run(reservation())]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    const data = await planningData(owners[0], today); expect(data.reservations).toHaveLength(1); expect(data.wallets[0].balanceCentavos).toBe("100000");
  });
  it("shares the owner lock between reservation funding and ledger spending", async () => {
    const results = await Promise.allSettled([run(reservation()), finance({ action: "transaction.create", type: "EXPENSE", amount: "600", walletId: cash, categoryId: category, occurredAt: today })]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    const data = await planningData(owners[0], today);
    expect(BigInt(data.wallets[0].balanceCentavos)).toBeGreaterThanOrEqual(data.reservations.reduce((sum, row) => sum + BigInt(row.fundedCentavos), 0n));
  });
  it("replays one reservation and atomically closes/restarts the single open cycle", async () => {
    const key = randomUUID(); const results = await Promise.all([run({ ...reservation(), key }), run({ ...reservation(), key })]);
    expect(results[0].id).toBe(results[1].id);
    const first = await run(cycle());
    await run({ ...cycle(), action: "cycle.restart", id: first.id, version: 0 });
    expect(await getDb().budgetCycle.count({ where: { userId: owners[0], closedAt: null } })).toBe(1);
    expect((await getDb().budgetCycle.findUniqueOrThrow({ where: { id: first.id } })).closingSnapshot).toMatchObject({ availableCentavos: "40000" });
    expect(await getDb().reservation.count({ where: { userId: owners[0] } })).toBe(1);
  });
  it("releases protection before a real expense and derives the updated daily guide", async () => {
    await run(cycle()); const held = await run(reservation());
    await expect(finance({ action: "transaction.create", type: "EXPENSE", amount: "600", walletId: cash, categoryId: category, occurredAt: today })).rejects.toThrow(/reserved/);
    await run({ action: "reservation.release", id: held.id, version: 0 });
    await finance({ action: "transaction.create", type: "EXPENSE", amount: "600", walletId: cash, categoryId: category, occurredAt: today });
    const data = await planningData(owners[0], today); expect(data.guide).toMatchObject({ availableCentavos: "40000", reservedCentavos: "0", dailyCentavos: "13333" }); expect(data.todayExpenses).toBe("60000");
  });
  it("scopes cycle/reservation reads and mutations to the authenticated owner", async () => {
    const c = await run(cycle()), r = await run(reservation());
    await expect(run({ ...cycle(), userId: owners[0] }, owners[1])).rejects.toThrow();
    await expect(run({ action: "cycle.close", id: c.id, version: 0 }, owners[1])).rejects.toThrow();
    await expect(run({ action: "reservation.release", id: r.id, version: 0 }, owners[1])).rejects.toThrow();
    const foreign = await planningData(owners[1], today); expect(foreign.cycle).toBeNull(); expect(foreign.reservations).toHaveLength(0); expect(foreign.wallets).toHaveLength(0);
  });
  it("simulates without changing any wallet, ledger, cycle, reservation or audit record", async () => {
    await run(cycle()); await run(reservation());
    const snapshot = async () => {
      const db = getDb(), where = { userId: owners[0] };
      return { wallets: await db.wallet.findMany({ where }), entries: await db.financialTransaction.findMany({ where }), cycles: await db.budgetCycle.findMany({ where }), reservations: await db.reservation.findMany({ where }), audits: await db.financialAudit.findMany({ where }), operations: await db.financialOperation.findMany({ where }) };
    };
    const before = await snapshot(), data = await planningData(owners[0], today);
    expect(simulatePurchase({ name: "Shoes", price: "500", walletId: cash, purchaseDate: today }, data.wallets, data.reservations, data.cycle, today).outcome).toBe("USES_RESERVED");
    expect(await snapshot()).toEqual(before);
  });
});
