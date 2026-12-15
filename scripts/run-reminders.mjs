// Run from a trusted scheduler with server-only environment variables.
import "dotenv/config";
import {pathToFileURL} from "node:url";
export async function runReminders({url,secret,fetcher=fetch,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
 const endpoint=new URL(url);
 if(endpoint.protocol!=="https:"&&!(endpoint.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(endpoint.hostname)))throw new Error("Use HTTPS for the reminder endpoint.");
 if(endpoint.username||endpoint.password||endpoint.pathname!=="/api/jobs/reminders"||!secret||secret.length<32)throw new Error("Configure the reminder URL and a secret of at least 32 characters.");
 let cursor=null,processed=0;const seen=new Set();
 for(;;){endpoint.search="";if(cursor)endpoint.searchParams.set("cursor",cursor);let data;
  for(let attempt=0;attempt<3;attempt++){try{const response=await fetcher(endpoint,{method:"POST",headers:{Authorization:`Bearer ${secret}`},redirect:"error",signal:AbortSignal.timeout(120000)});if(!response.ok)throw new Error("Reminder request failed.");data=await response.json();if(!Number.isSafeInteger(data.processed)||data.processed<0||typeof data.complete!=="boolean"||(!data.complete&&(typeof data.nextCursor!=="string"||!data.nextCursor)))throw new Error("Invalid scheduler response.");break;}catch{if(attempt===2)throw new Error("Reminder job failed after three attempts. Restarting safely retries completed pages.");await pause(1000*2**attempt);}}
  processed+=data.processed;if(data.complete)return processed;
  if(seen.has(data.nextCursor))throw new Error("Reminder pagination did not advance.");seen.add(data.nextCursor);cursor=data.nextCursor;
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{const processed=await runReminders({url:process.env.PISO_REMINDER_URL,secret:process.env.CRON_SECRET});console.log(`Reminder job completed for ${processed} accounts.`);}catch{console.error("Reminder job failed. Check server-only configuration and server health, then retry.");process.exitCode=1;}
}
