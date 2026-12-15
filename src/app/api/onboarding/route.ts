import { enforceRateLimit } from "@/lib/security/rate-limit";
import { currentUser } from "@/lib/auth/server";
import { ensureProfile } from "@/lib/auth/profile";
import { persistSetup, SetupError, localToday } from "@/features/onboarding/domain";
import { setupRepository } from "@/features/onboarding/repository";
import { failure, json, readMutation, RequestError } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const identity = await currentUser();
    if (!identity) throw new RequestError("Your session expired. Log in again to continue.", 401);
    const input = await readMutation(request);
    const profile = await ensureProfile(identity);
    await enforceRateLimit("account:write",identity.id,120,60);
    const draft = await persistSetup(setupRepository, identity.id, input.payload, input.version, input.step, input.finish, localToday(new Date(), profile.preferences?.timezone ?? "Asia/Manila"), input.back ?? false);
    return json({ draft });
  } catch (error) {
    if (error instanceof SetupError) return failure(new RequestError(error.message, error.status, error.fields));
    return failure(error);
  }
}
