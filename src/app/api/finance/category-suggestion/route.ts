import { financeIdentity } from "@/features/finance/service";
import { FinanceError } from "@/features/finance/domain";
import { normalizeMerchant } from "@/features/finance/category-suggestions";
import { categorySuggestionFor } from "@/features/finance/category-suggestion-read";
import { failure, json, readMutation, RequestError } from "@/lib/http";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export async function POST(request: Request) {
  try {
    const profile = await financeIdentity();
    const input = await readMutation(request);
    normalizeMerchant(input.merchant);
    await enforceRateLimit("account:category-suggestion", profile.id, 20, 60);
    return json({ suggestion: await categorySuggestionFor(profile.id, input.merchant as string) });
  } catch (error) {
    return failure(error instanceof FinanceError ? new RequestError(error.message, error.status, error.fields) : error);
  }
}
