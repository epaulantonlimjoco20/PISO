import "server-only";
import { financeIdentity } from "@/features/finance/service";
import { localToday } from "@/features/finance/domain";
import { executeTargets } from "./engine";
import { targetRepository } from "./repository";
export async function mutateTargets(input: Record<string, unknown>) {
  const profile = await financeIdentity();
  return executeTargets(targetRepository, profile.id, input, localToday(new Date(), profile.preferences?.timezone));
}
