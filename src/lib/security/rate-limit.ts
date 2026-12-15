import "server-only";
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { RequestError } from "@/lib/http";

export function rateKey(scope: string, subject: string, secret: string) {
  if(secret.length < 32)throw new Error("Configure a rate-limit secret of at least 32 characters.");
  return createHmac("sha256",secret).update(`${scope}:${subject}`).digest("hex");
}
export function rateLimitSql(key: string, limit: number, seconds: number) {
  if(!/^[a-f0-9]{64}$/.test(key) || !Number.isInteger(limit) || limit<1 || limit>1000000 || !Number.isInteger(seconds) || seconds<1 || seconds>86400)throw new Error("Invalid rate policy.");
  return Prisma.sql`INSERT INTO request_rate_limits(key,count,"resetAt") VALUES(${key},1,NOW()+${seconds} * INTERVAL '1 second')
    ON CONFLICT(key) DO UPDATE SET count=CASE WHEN request_rate_limits."resetAt"<=NOW() THEN 1 ELSE request_rate_limits.count+1 END,
    "resetAt"=CASE WHEN request_rate_limits."resetAt"<=NOW() THEN NOW()+${seconds} * INTERVAL '1 second' ELSE request_rate_limits."resetAt" END,"updatedAt"=NOW()
    WHERE request_rate_limits."resetAt"<=NOW() OR request_rate_limits.count<${limit} RETURNING key`;
}
export async function enforceRateLimit(scope: string, subject: string, limit: number, seconds: number) {
  const secret=process.env.PISO_RATE_LIMIT_SECRET || (process.env.NODE_ENV !== "production" ? "piso-development-rate-key-not-for-release" : "");
  if(secret.length<32)throw new RequestError("Account protection is unavailable. Please try again later.",503);
  const rows=await getDb().$queryRaw<Array<{key:string}>>(rateLimitSql(rateKey(scope,subject,secret),limit,seconds));
  if(!rows.length)throw new RequestError("Too many requests. Please wait before trying again.",429,undefined,seconds);
}
export async function enforceAuthRate(request: Request, action: string, email: string) {
  await enforceRateLimit(`auth:${action}`,email.trim().toLowerCase(),action==="login"?10:5,900);
  // Only Vercel's own header is trusted, and only on that hosting platform.
  // Other hosts require an independently verified edge/WAF policy.
  if(process.env.VERCEL === "1") {
    const ip=request.headers.get("x-vercel-forwarded-for")?.trim();
    if(!ip || !isIP(ip))throw new RequestError("Account protection is unavailable. Please try again later.",503);
    await enforceRateLimit("auth:network",ip,60,900);
  }
}
