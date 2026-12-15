import { currentUser } from "@/lib/auth/server";
import { ensureProfile } from "@/lib/auth/profile";
import { failure,json,readMutation,RequestError } from "@/lib/http";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { executeDeletionRequest } from "@/features/account/deletion-domain";
import { deletionRepository } from "@/features/account/deletion-repository";
import { FinanceError } from "@/features/finance/domain";
export async function POST(request:Request){try{
  const identity=await currentUser();if(!identity)throw new RequestError("Please log in again.",401);
  const input=await readMutation(request);await ensureProfile(identity);
  await enforceRateLimit("account:deletion",identity.id,10,900);
  return json(await executeDeletionRequest(deletionRepository,identity.id,input));
}catch(error){return failure(error instanceof FinanceError?new RequestError(error.message,error.status,error.fields):error);}}
