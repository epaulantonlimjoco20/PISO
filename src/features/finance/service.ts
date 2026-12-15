import "server-only";
import { currentUser } from "@/lib/auth/server";
import { ensureProfile } from "@/lib/auth/profile";
import { executeFinance } from "./engine";
import { financeRepository } from "./repository";
import { FinanceError, localToday } from "./domain";

export async function financeIdentity() {
  const identity = await currentUser();
  if (!identity) throw new FinanceError("Your session expired. Please log in again.", 401);
  const profile = await ensureProfile(identity);
  if (!profile.onboardedAt) throw new FinanceError("Finish your initial setup before managing transactions.", 403);
  return profile;
}
export async function mutateFinance(input: Record<string, unknown>) {
  const profile = await financeIdentity();
  return executeFinance(financeRepository, profile.id, input, localToday(new Date(), profile.preferences?.timezone));
}
