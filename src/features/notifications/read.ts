import "server-only";
import { getDb } from "@/lib/db";
import { refreshAccountNotifications } from "./sync";
import { noticeView } from "./repository";
export async function unreadNotices(owner:string){return getDb().notification.count({where:{userId:owner,readAt:null,resolvedAt:null}});}
export async function notificationData(owner:string,today:string,page=1,unreadOnly=false){await refreshAccountNotifications(owner,today);return getDb().$transaction(async tx=>{
 const where={userId:owner,...(unreadOnly?{readAt:null,resolvedAt:null}:{})};const rows=await tx.notification.findMany({where,orderBy:[{createdAt:"desc"},{id:"asc"}],skip:(page-1)*20,take:20});const preferences=await tx.userPreferences.findUnique({where:{userId:owner}});
 return{rows:rows.map(noticeView),total:await tx.notification.count({where}),unread:await tx.notification.count({where:{userId:owner,readAt:null,resolvedAt:null}}),preferences:{billNotifications:preferences?.billNotifications??true,budgetNotifications:preferences?.budgetNotifications??true,milestoneNotifications:preferences?.milestoneNotifications??true}};
 },{isolationLevel:"RepeatableRead"});}
