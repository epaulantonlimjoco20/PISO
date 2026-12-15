import { Prisma } from "@/generated/prisma/client";
export function budgetSpendingSql(owner: string, budgetIds: string[]) {
  return Prisma.sql`
    SELECT b.id, COALESCE(SUM(f."amountCentavos"),0)::text AS spent
    FROM category_budgets b LEFT JOIN financial_transactions f
      ON f."userId" = b."userId" AND f."categoryId" = b."categoryId"
      AND f.type = 'EXPENSE' AND f."deletedAt" IS NULL
      AND f."occurredAt" BETWEEN b."startDate" AND b."endDate"
    WHERE b."userId" = ${owner}::uuid AND b.id IN (${Prisma.join(budgetIds.map(id => Prisma.sql`${id}::uuid`))})
    GROUP BY b.id
  `;
}
