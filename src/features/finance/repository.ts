import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { balanceSql, solvencySql, reservationCoverageSql } from "./sql";
import { syncBudgetWarnings } from "@/features/targets/warnings";
import { FinanceError, type WalletRecord, type CategoryRecord, type EntryRecord, type FinanceRepository, type FinanceTransaction, type MutationResult } from "./domain";

type DbWallet = Awaited<ReturnType<ReturnType<typeof getDb>["wallet"]["findFirst"]>>;
type DbCategory = Awaited<ReturnType<ReturnType<typeof getDb>["category"]["findFirst"]>>;
type DbEntry = Awaited<ReturnType<ReturnType<typeof getDb>["financialTransaction"]["findFirst"]>>;
export const walletRecord = (row: NonNullable<DbWallet>): WalletRecord => ({ ...row, archivedAt: row.archivedAt?.toISOString() ?? null });
export const categoryRecord = (row: NonNullable<DbCategory>): CategoryRecord => ({ ...row, archivedAt: row.archivedAt?.toISOString() ?? null });
export const entryRecord = (row: NonNullable<DbEntry>): EntryRecord => ({ ...row, occurredAt: row.occurredAt.toISOString().slice(0, 10), createdAt: row.createdAt.toISOString(), deletedAt: row.deletedAt?.toISOString() ?? null });
const snapshot = (value: unknown): Prisma.InputJsonValue => JSON.parse(JSON.stringify(value, (_, item) => typeof item === "bigint" ? item.toString() : item));

/** An owner-row lock is shared with onboarding. All financial writers take it before any balance read. */
export async function withOwnerLock<T>(owner: string, work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return getDb().$transaction(async tx => {
      const owners = await tx.$queryRaw<Array<{ id: string; deletionStartedAt:Date|null }>>`SELECT id,"deletionStartedAt" FROM users WHERE id = ${owner}::uuid FOR UPDATE`;
      if (!owners.length) throw new FinanceError("Your profile is unavailable. Sign in again.", 401);
      if(owners[0].deletionStartedAt)throw new FinanceError("Account deletion is in progress.",410);
      return work(tx);
    }, { isolationLevel: "ReadCommitted", maxWait: 10000, timeout: 15000 });
}
export function financeTransaction(tx: Prisma.TransactionClient, owner: string): FinanceTransaction {
      return {
        async wallet(id) { const row = await tx.wallet.findFirst({ where: { id, userId: owner } }); return row ? walletRecord(row) : null; },
        async category(id) { const row = await tx.category.findFirst({ where: { id, userId: owner } }); return row ? categoryRecord(row) : null; },
        async entry(id) { const row = await tx.financialTransaction.findFirst({ where: { id, userId: owner } }); return row ? entryRecord(row) : null; },
        async balance(walletId) {
          const rows = await tx.$queryRaw<Array<{ balance: bigint }>>(balanceSql(owner, walletId));
          if (!rows[0]) throw new FinanceError("Wallet not found.", 404);
          return rows[0].balance;
        },
        async reserved(walletId) {
          return (await tx.reservation.aggregate({ where: { userId: owner, walletId, releasedAt: null }, _sum: { fundedCentavos: true } }))._sum.fundedCentavos ?? 0n;
        },
        async isBillPayment(entryId) { return !!await tx.billPayment.findFirst({ where: { transactionId: entryId, userId: owner }, select: { id: true } }); },
        async assertSolvent(walletIds) {
          const bad = await tx.$queryRaw<Array<{ id: string }>>(solvencySql(owner, walletIds));
          if (bad.length) throw new FinanceError("This change would leave insufficient funds on a recorded date or exceed the balance limit. Review the amount and history.");
          const unfunded = await tx.$queryRaw<Array<{ id: string }>>(reservationCoverageSql(owner, walletIds));
          if (unfunded.length) throw new FinanceError("This change would use reserved funds. Reduce or release the reservation before spending, transferring, or removing its funding.");
          await syncBudgetWarnings(tx, owner);
        },
        async saveWallet(row, create) {
          const data = { name: row.name, type: row.type, openingBalanceCentavos: row.openingBalanceCentavos, icon: row.icon, includeInSpendable: row.includeInSpendable, archivedAt: row.archivedAt ? new Date(row.archivedAt) : null, version: row.version };
          if (create) await tx.wallet.create({ data: { id: row.id, userId: owner, ...data } });
          else await tx.wallet.updateMany({ where: { id: row.id, userId: owner }, data });
        },
        async saveCategory(row, create) {
          const data = { name: row.name, isIncome: row.isIncome, icon: row.icon, color: row.color, archivedAt: row.archivedAt ? new Date(row.archivedAt) : null, version: row.version };
          if (create) await tx.category.create({ data: { id: row.id, userId: owner, ...data } });
          else await tx.category.updateMany({ where: { id: row.id, userId: owner }, data });
        },
        async saveEntry(row, create) {
          const data = { walletId: row.walletId, destinationWalletId: row.destinationWalletId, categoryId: row.categoryId, type: row.type, amountCentavos: row.amountCentavos, merchant: row.merchant, note: row.note, occurredAt: new Date(`${row.occurredAt}T00:00:00Z`), createdAt: new Date(row.createdAt), deletedAt: row.deletedAt ? new Date(row.deletedAt) : null, version: row.version, previousBalanceCentavos: row.previousBalanceCentavos, targetBalanceCentavos: row.targetBalanceCentavos };
          if (create) await tx.financialTransaction.create({ data: { id: row.id, userId: owner, ...data } });
          else await tx.financialTransaction.updateMany({ where: { id: row.id, userId: owner }, data });
        },
        async audit(entityId, action, before, after) {
          await tx.financialAudit.create({ data: { userId: owner, entityId, action, before: before === null ? Prisma.JsonNull : snapshot(before), after: after === null ? Prisma.JsonNull : snapshot(after) } });
        },
        async operation(key) {
          const row = await tx.financialOperation.findUnique({ where: { userId_key: { userId: owner, key } } });
          return row ? { requestHash: row.requestHash, result: row.result as MutationResult } : null;
        },
        async saveOperation(key, requestHash, result) { await tx.financialOperation.create({ data: { userId: owner, key, requestHash, result } }); },
      };
}
export const financeRepository: FinanceRepository = {
  transaction: (owner, work) => withOwnerLock(owner, tx => work(financeTransaction(tx, owner))),
};
