import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { financeTransaction, withOwnerLock } from "@/features/finance/repository";
import { walletBalancesSql } from "@/features/finance/sql";
import type { CycleView, Guide, PlanningWallet, ReservationView } from "./domain";
import type { PlanningRepository, PlanningTransaction } from "./engine";

export const dateOnly = (date: Date) => date.toISOString().slice(0, 10);
export function cycleView(row: Prisma.BudgetCycleGetPayload<{ include: { wallets: true } }>): CycleView {
  return { ...row, startDate: dateOnly(row.startDate), endDate: dateOnly(row.endDate), closedAt: row.closedAt?.toISOString() ?? null, closingSnapshot: row.closingSnapshot as Guide | null, walletIds: row.wallets.map(wallet => wallet.walletId) };
}
export function reservationView(row: Prisma.ReservationGetPayload<object>): ReservationView {
  return { ...row, amountCentavos: row.amountCentavos.toString(), fundedCentavos: row.fundedCentavos.toString(), dueDate: row.dueDate ? dateOnly(row.dueDate) : null, releasedAt: row.releasedAt?.toISOString() ?? null };
}
export async function planningWallets(tx: Prisma.TransactionClient, owner: string): Promise<PlanningWallet[]> {
  const balances = new Map((await tx.$queryRaw<Array<{ id: string; balance: bigint }>>(walletBalancesSql(owner))).map(row => [row.id, row.balance.toString()]));
  const wallets = await tx.wallet.findMany({ where: { userId: owner }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  return wallets.map(wallet => ({ id: wallet.id, name: wallet.name, includeInSpendable: wallet.includeInSpendable, archivedAt: wallet.archivedAt?.toISOString() ?? null, balanceCentavos: balances.get(wallet.id) ?? wallet.openingBalanceCentavos.toString() }));
}
export function planningTransaction(tx: Prisma.TransactionClient, owner: string): PlanningTransaction {
  return {
    ...financeTransaction(tx, owner),
    wallets: () => planningWallets(tx, owner),
    async activeCycle() { const row = await tx.budgetCycle.findFirst({ where: { userId: owner, closedAt: null }, include: { wallets: true } }); return row ? cycleView(row) : null; },
    async cycle(id) { const row = await tx.budgetCycle.findFirst({ where: { id, userId: owner }, include: { wallets: true } }); return row ? cycleView(row) : null; },
    async reservations() { return (await tx.reservation.findMany({ where: { userId: owner, releasedAt: null } })).map(reservationView); },
    async reservation(id) { const row = await tx.reservation.findFirst({ where: { id, userId: owner } }); return row ? reservationView(row) : null; },
    async saveCycle(row, create) {
      const data = { name: row.name, startDate: new Date(`${row.startDate}T00:00:00Z`), endDate: new Date(`${row.endDate}T00:00:00Z`), closedAt: row.closedAt ? new Date(row.closedAt) : null, closingSnapshot: row.closingSnapshot ? row.closingSnapshot as unknown as Prisma.InputJsonValue : Prisma.DbNull, version: row.version };
      if (create) await tx.budgetCycle.create({ data: { id: row.id, userId: owner, ...data } });
      else await tx.budgetCycle.updateMany({ where: { id: row.id, userId: owner }, data });
      if (!row.closedAt) {
        await tx.budgetCycleWallet.deleteMany({ where: { cycleId: row.id, userId: owner } });
        await tx.budgetCycleWallet.createMany({ data: row.walletIds.map(walletId => ({ cycleId: row.id, walletId, userId: owner })) });
      }
    },
    async saveReservation(row, create) {
      const data = { walletId: row.walletId, goalId: row.goalId ?? null, name: row.name, amountCentavos: BigInt(row.amountCentavos), fundedCentavos: BigInt(row.fundedCentavos), dueDate: row.dueDate ? new Date(`${row.dueDate}T00:00:00Z`) : null, note: row.note, releasedAt: row.releasedAt ? new Date(row.releasedAt) : null, version: row.version };
      if (create) await tx.reservation.create({ data: { id: row.id, userId: owner, ...data } });
      else await tx.reservation.updateMany({ where: { id: row.id, userId: owner }, data });
    },
  };
}
export const planningRepository: PlanningRepository = {
  transaction: (owner, work) => withOwnerLock(owner, tx => work(planningTransaction(tx, owner))),
};
