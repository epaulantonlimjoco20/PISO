import "server-only";
import { financeIdentity } from "@/features/finance/service";
import { executeNotices } from "./engine";
import { noticeRepository } from "./repository";
export async function mutateNotices(input:Record<string,unknown>){const profile=await financeIdentity();return executeNotices(noticeRepository,profile.id,input);}
