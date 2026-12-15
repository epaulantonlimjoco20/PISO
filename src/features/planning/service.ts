import "server-only";
import { financeIdentity } from "@/features/finance/service";
import { localToday } from "@/features/finance/domain";
import { executePlanning } from "./engine";
import { planningRepository } from "./repository";
import { planningData } from "./read";
import { simulatePurchase, validateSimulation } from "./domain";

export async function mutatePlanning(input: Record<string, unknown>) {
  const profile = await financeIdentity();
  return executePlanning(planningRepository, profile.id, input, localToday(new Date(), profile.preferences?.timezone));
}
export async function simulatePlanning(input: Record<string, unknown>) {
  const profile = await financeIdentity();
  const today = localToday(new Date(), profile.preferences?.timezone);
  const validated = validateSimulation(input, today);
  const data = await planningData(profile.id, today);
  return simulatePurchase(validated, data.wallets, data.reservations, data.cycle, today);
}
