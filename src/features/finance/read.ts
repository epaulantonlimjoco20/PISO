import "server-only";
import { Prisma, type FinancialType } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { expenseDefaults, incomeDefaults, type WalletRecord, type EntryRecord, type CategoryRecord } from "./domain";
import { walletRecord, categoryRecord, entryRecord } from "./repository";
import type { HistoryFilters } from "./filters";
import { walletBalancesSql } from "./sql";
import { currentPlanning } from "@/features/planning/read";
import { targetSummary } from "@/features/targets/read";

export type WalletView = WalletRecord & { balanceCentavos: string };
export type EntryView = Omit<EntryRecord, "amountCentavos" | "previousBalanceCentavos" | "targetBalanceCentavos"> & { amountCentavos: string; previousBalanceCentavos: string | null; targetBalanceCentavos: string | null; walletName: string; destinationWalletName: string | null; categoryName: string | null; categoryIcon: string; categoryColor: string };
export type FinanceOptions = { wallets: WalletView[]; categories: CategoryRecord[]; today: string; hideBalances: boolean };
export const PAGE_SIZE = 20;
export async function seedCategories(owner: string) {
  await getDb().category.createMany({ data: [...expenseDefaults.map(name => ({ name, isIncome: false })), ...incomeDefaults.map(name => ({ name, isIncome: true }))].map(row => ({ ...row, userId: owner, defaultKey: `${row.isIncome ? "income" : "expense"}:${row.name}`, icon: row.name === "Food & Drinks" ? "food" : row.name === "Transportation" ? "transport" : "tag" })), skipDuplicates: true });
}
export async function walletViews(owner: string): Promise<WalletView[]> {
  return getDb().$transaction(tx => readWalletViews(tx, owner), { isolationLevel: "RepeatableRead" });
}
async function readWalletViews(tx: Prisma.TransactionClient, owner: string): Promise<WalletView[]> {
  const rows = await tx.$queryRaw<Array<{ id: string; balance: bigint }>>(walletBalancesSql(owner));
  const balances = new Map(rows.map(row => [row.id, row.balance.toString()]));
  const wallets = await tx.wallet.findMany({ where: { userId: owner }, orderBy: [{ archivedAt: "asc" }, { createdAt: "asc" }] });
  return wallets.map(row => ({ ...walletRecord(row), balanceCentavos: balances.get(row.id) ?? row.openingBalanceCentavos.toString() }));
}
export async function optionsFor(owner: string, today: string, hideBalances = false): Promise<FinanceOptions> {
  await seedCategories(owner);
  const [wallets, categories] = await Promise.all([walletViews(owner), getDb().category.findMany({ where: { userId: owner }, orderBy: [{ archivedAt: "asc" }, { name: "asc" }] })]);
  return { wallets, categories: categories.map(categoryRecord), today, hideBalances };
}
export function historyWhere(owner: string, filters: HistoryFilters): Prisma.FinancialTransactionWhereInput {
  const and: Prisma.FinancialTransactionWhereInput[] = [];
  if (filters.wallet) and.push({ OR: [{ walletId: filters.wallet }, { destinationWalletId: filters.wallet }] });
  if (filters.search) and.push({ OR: [{ merchant: { contains: filters.search, mode: "insensitive" } }, { note: { contains: filters.search, mode: "insensitive" } }, { wallet: { name: { contains: filters.search, mode: "insensitive" } } }, { category: { name: { contains: filters.search, mode: "insensitive" } } }, { destinationWallet: { name: { contains: filters.search, mode: "insensitive" } } }] });
  return { userId: owner, deletedAt: null, ...(filters.category ? { categoryId: filters.category } : {}), ...(filters.type ? { type: filters.type as FinancialType } : {}), ...((filters.start || filters.end) ? { occurredAt: { ...(filters.start ? { gte: new Date(`${filters.start}T00:00:00Z`) } : {}), ...(filters.end ? { lte: new Date(`${filters.end}T00:00:00Z`) } : {}) } } : {}), AND: and };
}
export function historyOrder(sort: string): Prisma.FinancialTransactionOrderByWithRelationInput[] {
  if (sort.startsWith("amount")) return [{ amountCentavos: sort === "amount-high" ? "desc" : "asc" }, { id: "asc" }];
  return [{ occurredAt: sort === "oldest" ? "asc" : "desc" }, { createdAt: "desc" }, { id: "asc" }];
}
const entryInclude = { wallet: true, destinationWallet: true, category: true } satisfies Prisma.FinancialTransactionInclude;
export function entryView(row: Prisma.FinancialTransactionGetPayload<{ include: typeof entryInclude }>): EntryView {
  return { ...entryRecord(row), amountCentavos: row.amountCentavos.toString(), previousBalanceCentavos: row.previousBalanceCentavos?.toString() ?? null, targetBalanceCentavos: row.targetBalanceCentavos?.toString() ?? null, walletName: row.wallet.name, destinationWalletName: row.destinationWallet?.name ?? null, categoryName: row.category?.name ?? null, categoryIcon: row.category?.icon ?? (row.type === "TRANSFER" ? "wallet" : "tag"), categoryColor: row.category?.color ?? "slate" };
}
export async function history(owner: string, filters: HistoryFilters) {
  const db = getDb(); const where = historyWhere(owner, filters);
  return db.$transaction(async tx => {
    const total = await tx.financialTransaction.count({ where });
    const rows = await tx.financialTransaction.findMany({ where, include: entryInclude, orderBy: historyOrder(filters.sort), skip: (filters.page - 1) * PAGE_SIZE, take: PAGE_SIZE });
    return { total, rows: rows.map(entryView), pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
  }, { isolationLevel: "RepeatableRead" });
}
export async function ownedEntry(owner: string, id: string) {
  const row = await getDb().financialTransaction.findFirst({ where: { id, userId: owner, deletedAt: null }, include: entryInclude });
  return row ? entryView(row) : null;
}
async function periodTotals(tx: Prisma.TransactionClient, owner: string, start: string, end: string) {
  const rows = await tx.financialTransaction.groupBy({ by: ["type"], where: { userId: owner, deletedAt: null, type: { in: ["INCOME", "EXPENSE"] }, occurredAt: { gte: new Date(`${start}T00:00:00Z`), lte: new Date(`${end}T00:00:00Z`) } }, _sum: { amountCentavos: true } });
  const income = rows.find(row => row.type === "INCOME")?._sum.amountCentavos ?? 0n;
  const expenses = rows.find(row => row.type === "EXPENSE")?._sum.amountCentavos ?? 0n;
  return { income, expenses, net: income - expenses };
}
export async function dashboardData(owner: string, today: string, hideBalances = false) {
  await seedCategories(owner);
  return getDb().$transaction(async tx => {
    const wallets = await readWalletViews(tx, owner);
    const categories = await tx.category.findMany({ where: { userId: owner }, orderBy: [{ archivedAt: "asc" }, { name: "asc" }] });
    const recent = await tx.financialTransaction.findMany({ where: { userId: owner, deletedAt: null }, include: entryInclude, orderBy: historyOrder("newest"), take: 5 });
    const totals = await periodTotals(tx, owner, `${today.slice(0, 7)}-01`, today);
    const income = await tx.incomeSchedule.findUnique({ where: { userId: owner } });
    const plan = await tx.setupPlan.findUnique({ where: { userId: owner } });
    const planning = await currentPlanning(tx, owner, today, wallets);
    const targets = await targetSummary(tx, owner, today);
    return { options: { wallets, categories: categories.map(categoryRecord), today, hideBalances }, recent: recent.map(entryView), totals, income, plan, planning, targets };
  }, { isolationLevel: "RepeatableRead" });
}
