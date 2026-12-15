import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { withOwnerLock,financeTransaction } from "@/features/finance/repository";
import type { NoticeView } from "./domain";
import type { NoticeRepository } from "./engine";
export const noticeView=(row:Prisma.NotificationGetPayload<object>):NoticeView=>({...row,kind:row.kind as NoticeView["kind"],readAt:row.readAt?.toISOString()??null,resolvedAt:row.resolvedAt?.toISOString()??null,createdAt:row.createdAt.toISOString()});
export const noticeRepository:NoticeRepository={transaction:(owner,work)=>withOwnerLock(owner,tx=>work({
 ...financeTransaction(tx,owner),
 async notice(id){const row=await tx.notification.findFirst({where:{id,userId:owner}});return row?noticeView(row):null;},
 async read(id){await tx.notification.updateMany({where:{userId:owner,...(id?{id}:{}),readAt:null},data:{readAt:new Date()}});},
 async preferences(){const row=await tx.userPreferences.findUnique({where:{userId:owner}});return{billNotifications:row?.billNotifications??true,budgetNotifications:row?.budgetNotifications??true,milestoneNotifications:row?.milestoneNotifications??true};},
 async savePreferences(row){await tx.userPreferences.upsert({where:{userId:owner},update:row,create:{userId:owner,...row}});},
}))};
