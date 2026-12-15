import { getDb } from "@/lib/db";
import { authorizedReminderJob } from "@/features/notifications/job-auth";
import { recordOperationalError } from "@/lib/observability";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:Request){
  const headers={"Cache-Control":"no-store","X-Robots-Tag":"noindex"};
  if(new URL(request.url).searchParams.get("deep")!=="1")return Response.json({status:"alive"},{headers});
  if(!authorizedReminderJob(request.headers.get("authorization"),process.env.CRON_SECRET))return Response.json({error:"Unauthorized."},{status:401,headers});
  try{await getDb().$queryRaw`SELECT 1`;return Response.json({status:"database-reachable"},{headers});}
  catch(error){recordOperationalError("job",error);return Response.json({status:"unavailable"},{status:503,headers});}
}
