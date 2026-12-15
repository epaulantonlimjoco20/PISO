import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { CATEGORY_SAMPLE_LIMIT, suggestCategory, type CategorySample } from "./category-suggestions";

/** One SELECT supplies a coherent, owned sample without loading amounts or notes. */
export function categorySuggestionSql(owner: string) {
  return Prisma.sql`
    SELECT f.merchant, c.id AS "categoryId", c.name AS "categoryName"
    FROM financial_transactions f
    JOIN categories c ON c.id = f."categoryId" AND c."userId" = f."userId"
    WHERE f."userId" = ${owner}::uuid AND f.type = 'EXPENSE' AND f."deletedAt" IS NULL
      AND c."archivedAt" IS NULL AND c."isIncome" = FALSE
    ORDER BY f."occurredAt" DESC, f."createdAt" DESC, f.id ASC
    LIMIT ${CATEGORY_SAMPLE_LIMIT}
  `;
}

export async function categorySuggestionFor(owner: string, merchant: string) {
  const samples = await getDb().$queryRaw<CategorySample[]>(categorySuggestionSql(owner));
  return suggestCategory(merchant, samples);
}
