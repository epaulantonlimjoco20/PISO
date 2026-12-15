import "server-only";
import { financeIdentity } from "@/features/finance/service";
import { localToday } from "@/features/finance/domain";
import { executeBills } from "./engine";
import { billRepository } from "./repository";
export async function mutateBills(input:Record<string,unknown>){const profile=await financeIdentity();return executeBills(billRepository,profile.id,input,localToday(new Date(),profile.preferences?.timezone));}
