import { enforceRateLimit } from "@/lib/security/rate-limit";
import { financeIdentity } from "@/features/finance/service";
import { FinanceError } from "@/features/finance/domain";
import { mutateNotices } from "@/features/notifications/service";
import { failure,json,readMutation,RequestError } from "@/lib/http";
export async function POST(request:Request){try{const profile=await financeIdentity(); const input=await readMutation(request); await enforceRateLimit("account:write",profile.id,120,60);return json(await mutateNotices(input));}catch(error){return failure(error instanceof FinanceError?new RequestError(error.message,error.status,error.fields):error);}}
