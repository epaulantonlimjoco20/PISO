import { currentUser } from "@/lib/auth/server";
import { ensureProfile } from "@/lib/auth/profile";
import { failure,readMutation,RequestError } from "@/lib/http";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { exportAccount } from "@/features/account/export";
export const runtime="nodejs";
export const maxDuration=60;
export async function POST(request:Request){try{
  const identity=await currentUser();if(!identity)throw new RequestError("Please log in again.",401);
  await readMutation(request);await ensureProfile(identity);await enforceRateLimit("account:export",identity.id,3,900);
  const body=await exportAccount(identity.id,identity.email);
  return new Response(body,{headers:{"Content-Type":"application/json; charset=utf-8","Content-Disposition":"attachment; filename=\"piso-account.json\"","Cache-Control":"private, no-store","Vary":"Cookie","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, noarchive"}});
}catch(error){return failure(error);}}
