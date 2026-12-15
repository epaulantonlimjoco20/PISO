import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { budgetSpendingSql } from "./sql";
import { reachedThresholds } from "./domain";

export async function syncBudgetWarnings(tx: Prisma.TransactionClient, owner: string) {
  const budgets = await tx.categoryBudget.findMany({ where: { userId: owner, archivedAt: null, notificationsEnabled: true }, take: 100 });
  if (!budgets.length) return;
  const spending = await tx.$queryRaw<Array<{ id: string; spent: string }>>(budgetSpendingSql(owner, budgets.map(row => row.id)));
  const amounts = new Map(spending.map(row => [row.id, BigInt(row.spent)]));
  const warnings = budgets.flatMap(row => reachedThresholds(amounts.get(row.id) ?? 0n, row.limitCentavos, row.thresholds).map(threshold => ({ id: randomUUID(), userId: owner, budgetId: row.id, periodStart: row.startDate, periodEnd: row.endDate, threshold })));
  if (warnings.length) await tx.budgetWarning.createMany({ data: warnings, skipDuplicates: true });
}
