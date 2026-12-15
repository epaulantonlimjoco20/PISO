import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { localToday,uuidPattern } from "@/features/finance/domain";
import { withOwnerLock } from "@/features/finance/repository";
import { syncAccountNotifications } from "@/features/notifications/sync";
import { authorizedReminderJob } from "@/features/notifications/job-auth";
import { FinanceError } from "@/features/finance/domain";
import { recordOperationalError } from "@/lib/observability";
export const runtime="nodejs";
export async function POST(request:Request){
 if(!authorizedReminderJob(request.headers.get("authorization"),process.env.CRON_SECRET))return NextResponse.json({error:"Unauthorized."},{status:401});
 const cursor=new URL(request.url).searchParams.get("cursor");if(cursor&&!uuidPattern.test(cursor))return NextResponse.json({error:"Invalid cursor."},{status:400});
 try{const users=await getDb().user.findMany({where:{onboardedAt:{not:null},deletionStartedAt:null,...(cursor?{id:{gt:cursor}}:{})},orderBy:{id:"asc"},take:26,select:{id:true,preferences:{select:{timezone:true}}}}),batch=users.slice(0,25);
 for(const user of batch){try{await withOwnerLock(user.id,tx=>syncAccountNotifications(tx,user.id,localToday(new Date(),user.preferences?.timezone)));}catch(error){if(error instanceof FinanceError&&[401,410].includes(error.status))continue;throw error;}}
 return NextResponse.json({processed:batch.length,complete:users.length<=25,nextCursor:users.length>25?batch.at(-1)!.id:null},{headers:{"Cache-Control":"no-store"}});
 }catch(error){recordOperationalError("job",error);return NextResponse.json({error:"Reminder generation failed. Retry the same page; completed work is deduplicated."},{status:503,headers:{"Cache-Control":"no-store"}});}
}
