import { FinanceError } from "./domain";

export const CATEGORY_SAMPLE_LIMIT = 200;
export type CategorySample = { merchant: string; categoryId: string; categoryName: string };
export type CategorySuggestion = { categoryId: string; categoryName: string; explanation: string };

export function normalizeMerchant(value: unknown): string {
  if (typeof value !== "string" || value.length > 120) throw new FinanceError("Enter a merchant of up to 120 characters.");
  const normalized = value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
  if (!normalized || normalized.length > 120 || !/[\p{L}\p{N}]/u.test(normalized)) throw new FinanceError("Enter a merchant name to request a suggestion.");
  return normalized;
}

/** An internal agreement rule, never a probability or permission to record money. */
export function suggestCategory(merchant: string, samples: readonly CategorySample[]): CategorySuggestion | null {
  const name = normalizeMerchant(merchant);
  const counts = new Map<string, { sample: CategorySample; count: number }>();
  let matches = 0;
  for (const sample of samples.slice(0, CATEGORY_SAMPLE_LIMIT)) {
    let normalized: string;
    try { normalized = normalizeMerchant(sample.merchant); } catch { continue; }
    if (normalized !== name) continue;
    matches++;
    const bucket = counts.get(sample.categoryId) ?? { sample, count: 0 };
    bucket.count++;
    counts.set(sample.categoryId, bucket);
  }
  const ranked = [...counts.values()].sort((a, b) => b.count - a.count);
  const winner = ranked[0];
  if (!winner || winner.count < 3 || winner.count * 5 < matches * 4 || ranked[1]?.count === winner.count) return null;
  return { categoryId: winner.sample.categoryId, categoryName: winner.sample.categoryName, explanation: "Based on your past expenses in PISO." };
}
