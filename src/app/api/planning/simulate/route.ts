import { enforceRateLimit } from "@/lib/security/rate-limit";
import { financeIdentity } from "@/features/finance/service";
import { simulatePlanning } from "@/features/planning/service";
import { FinanceError } from "@/features/finance/domain";
import { failure, json, readMutation, RequestError } from "@/lib/http";

// Read-only POST: bounded private input, independently authenticated, no ledger or planning writes.
export async function POST(request: Request) {
  try { const profile=await financeIdentity(); const input=await readMutation(request); await enforceRateLimit("account:write",profile.id,120,60); return json(await simulatePlanning(input)); }
  catch (error) { return failure(error instanceof FinanceError ? new RequestError(error.message, error.status, error.fields) : error); }
}
