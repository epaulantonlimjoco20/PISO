import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { withOwnerLock, financeTransaction } from "@/features/finance/repository";
import type { DeletionRepository, DeletionView } from "./deletion-domain";

export const deletionView=(row:Prisma.AccountDeletionRequestGetPayload<object>):DeletionView=>({...row,requestedAt:row.requestedAt.toISOString(),startedAt:row.startedAt?.toISOString()??null,cancelledAt:row.cancelledAt?.toISOString()??null,completedAt:row.completedAt?.toISOString()??null});
export async function deletionRequestFor(owner:string){const row=await getDb().accountDeletionRequest.findUnique({where:{userId:owner}});return row?deletionView(row):null;}
export const deletionRepository:DeletionRepository={transaction:(owner,work)=>withOwnerLock(owner,async tx=>{
  const finance=financeTransaction(tx,owner);
  return work({operation:finance.operation,saveOperation:finance.saveOperation,request:async()=>{const row=await tx.accountDeletionRequest.findUnique({where:{userId:owner}});return row?deletionView(row):null;},save:async row=>{
    const data={status:row.status,version:row.version,requestedAt:new Date(row.requestedAt),cancelledAt:row.cancelledAt?new Date(row.cancelledAt):null,lastError:null};
    await tx.accountDeletionRequest.upsert({where:{userId:owner},create:{id:row.id,userId:owner,...data},update:data});
  }});
})};
