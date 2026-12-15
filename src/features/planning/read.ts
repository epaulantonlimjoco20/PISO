import "server-only";
import { getDb } from "@/lib/db";
import { budgetGuide } from "./domain";
import { cycleView, reservationView, planningWallets, dateOnly } from "./repository";
import type { Prisma } from "@/generated/prisma/client";
import type { PlanningWallet } from "./domain";

export async function currentPlanning(tx: Prisma.TransactionClient, owner: string, today: string, knownWallets?: PlanningWallet[]) {
  const wallets = knownWallets ?? await planningWallets(tx, owner);
  const row = await tx.budgetCycle.findFirst({ where: { userId: owner, closedAt: null }, include: { wallets: true } });
  const cycle = row ? cycleView(row) : null;
  const reservations = (await tx.reservation.findMany({ where: { userId: owner, releasedAt: null }, orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }, { id: "asc" }], take: 200 })).map(reservationView);
  return { wallets, cycle, reservations, guide: cycle ? budgetGuide(cycle, wallets, reservations, today) : null };
}

export async function planningData(owner: string, today: string, historyPage = 1) {
  return getDb().$transaction(async tx => {
    const { wallets, cycle, reservations, guide } = await currentPlanning(tx, owner, today);
    const todayExpenses = guide?.eligibleWalletIds.length ? (await tx.financialTransaction.aggregate({ where: { userId: owner, deletedAt: null, type: "EXPENSE", walletId: { in: guide.eligibleWalletIds }, occurredAt: new Date(`${today}T00:00:00Z`) }, _sum: { amountCentavos: true } }))._sum.amountCentavos ?? 0n : 0n;
    const cycleExpenses = cycle && guide?.eligibleWalletIds.length ? (await tx.financialTransaction.aggregate({ where: { userId: owner, deletedAt: null, type: "EXPENSE", walletId: { in: guide.eligibleWalletIds }, occurredAt: { gte: new Date(`${cycle.startDate}T00:00:00Z`), lte: new Date(`${(today < cycle.endDate ? today : cycle.endDate)}T00:00:00Z`) } }, _sum: { amountCentavos: true } }))._sum.amountCentavos ?? 0n : 0n;
    const pastCycles = (await tx.budgetCycle.findMany({ where: { userId: owner, closedAt: { not: null } }, include: { wallets: true }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (historyPage - 1) * 10, take: 10 })).map(cycleView);
    const pastCount = await tx.budgetCycle.count({ where: { userId: owner, closedAt: { not: null } } });
    const released = (await tx.reservation.findMany({ where: { userId: owner, releasedAt: { not: null } }, orderBy: [{ releasedAt: "desc" }, { id: "asc" }], skip: (historyPage - 1) * 10, take: 10 })).map(reservationView);
    const releasedCount = await tx.reservation.count({ where: { userId: owner, releasedAt: { not: null } } });
    const income = await tx.incomeSchedule.findUnique({ where: { userId: owner } });
    const expected = income?.nextExpectedDate ? dateOnly(income.nextExpectedDate) : null;
    return { wallets, cycle, reservations, guide, todayExpenses: todayExpenses.toString(), cycleExpenses: cycleExpenses.toString(), pastCycles, pastCount, released, releasedCount, suggestedEnd: expected && expected >= today ? expected : null, today };
  }, { isolationLevel: "RepeatableRead" });
}
export type PlanningData = Awaited<ReturnType<typeof planningData>>;
