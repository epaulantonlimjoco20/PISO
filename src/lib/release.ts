import { isPublicAuthKey } from "./auth/config.ts";
import { publicPolicy } from "./public-policy.ts";
export type ReadinessIssue={severity:"high"|"medium";code:string;message:string};
export function releaseEnvironmentIssues(env:Record<string,string|undefined>):ReadinessIssue[]{
  const issues:ReadinessIssue[]=[],add=(code:string,message:string,severity:"high"|"medium"="high")=>issues.push({severity,code,message});
  const https=(value:string|undefined)=>{try{const url=new URL(value||"");return url.protocol==="https:"&&!url.username&&!url.password&&url.pathname==="/"&&!url.search&&!url.hash&&!/^(localhost|127\.|\[::1\]|example\.|.*\.example$)/i.test(url.hostname);}catch{return false;}};
  if(!https(env.NEXT_PUBLIC_APP_URL))add("APP_ORIGIN","Configure the reviewed production HTTPS origin, without a path or credentials.");
  if(!https(env.NEXT_PUBLIC_SUPABASE_URL))add("AUTH_ORIGIN","Configure the reviewed HTTPS Supabase project URL.");
  if(!isPublicAuthKey(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||""))add("PUBLIC_AUTH_KEY","Configure a publishable key or legacy anon key; privileged keys are forbidden here.");
  for(const key of ["DATABASE_URL","DIRECT_URL"]){try{const url=new URL(env[key]||"");if(!["postgres:","postgresql:"].includes(url.protocol)||!url.username||!url.password||!url.pathname.slice(1)||/^(localhost|127\.|\[::1\])/.test(url.hostname)||url.searchParams.get("sslmode")!=="verify-full")throw new Error();}catch{add(key,"Configure a separate reviewed PostgreSQL connection with credentials and provider-verified TLS; never disable certificate verification.");}}
  if((env.PISO_RATE_LIMIT_SECRET||"").length<32)add("RATE_SECRET","Configure an independent random server-only rate-limit HMAC secret of at least 32 characters.");
  if(env.PISO_RATE_LIMIT_SECRET&&env.PISO_RATE_LIMIT_SECRET===env.CRON_SECRET)add("SECRET_REUSE","Use different rate-limit and job secrets.");
  const pool=Number(env.PISO_DB_POOL_MAX||3);if(!Number.isInteger(pool)||pool<1||pool>20)add("POOL_LIMIT","Set a reviewed connection pool size between 1 and 20.");
  const policy=publicPolicy(env);
  for(const [name,value] of Object.entries(policy))if(!value)add(`POLICY_${name.toUpperCase()}`,"Publish the actual operator, monitored contacts, processing region and enforced retention policy.");
  if(policy.receiptDays&&policy.backupDays&&policy.receiptDays<=policy.backupDays)add("RECEIPT_RETENTION","Deletion receipts must outlive the oldest restorable backup; approve the complete recovery policy.");
  if(env.PISO_REGISTRATION_ENABLED!=="true")add("REGISTRATION_CLOSED","Registration remains closed. Enable it only after release approval.","medium");
  if(!env.CRON_SECRET||!env.PISO_REMINDER_URL)add("REMINDERS_UNCONFIGURED","Automatic reminders are not configured or verified; keep delivery claims disabled.","medium");
  else{if(env.CRON_SECRET.length<32)add("JOB_SECRET","Use a random job secret of at least 32 characters.");try{const url=new URL(env.PISO_REMINDER_URL);if(url.origin!==new URL(env.NEXT_PUBLIC_APP_URL||"").origin||url.pathname!=="/api/jobs/reminders"||url.username||url.password||url.search||url.hash)throw new Error();}catch{add("JOB_ORIGIN","Reminder URL must be the reviewed app origin and exact reminder endpoint.");}}
  for(const [key,value] of Object.entries(env))if(key.startsWith("NEXT_PUBLIC_")&&value&&(/(SECRET|SERVICE_ROLE|DATABASE|DIRECT_URL|PASSWORD)/i.test(key)||value.startsWith("sb_secret_")))add("PUBLIC_SECRET","A privileged value appears in public configuration. Remove it and rotate any exposed credential.");
  return issues;
}
