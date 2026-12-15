import { NextResponse } from "next/server";
import { createAuthClient } from "@/lib/auth/server";
import { destinationFor, ensureProfile } from "@/lib/auth/profile";
import { appOrigin } from "@/lib/auth/config";
import { randomBytes, createHash } from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export async function GET(request: Request) {
  const url = new URL(request.url);
  const type = url.searchParams.get("type");
  const token_hash = url.searchParams.get("token_hash");
  const code = url.searchParams.get("code");
  const recovery = type === "recovery" || (!!code && url.searchParams.get("flow") === "recovery");
  let target = recovery ? "/reset-password?link=invalid" : "/verify-email?link=invalid";
  try {
    const client = await createAuthClient(true);
    if (client) {
      const result = token_hash && (type === "email" || type === "signup" || type === "recovery")
        ? await client.auth.verifyOtp({ token_hash, type })
        : code ? await client.auth.exchangeCodeForSession(code) : null;
      if (result && !result.error && result.data.user?.email_confirmed_at) {
        if (recovery) {
          const identity = result.data.user;
          await ensureProfile(identity);
          const grant = randomBytes(32).toString("hex");
          await getDb().recoveryGrant.create({ data: { tokenHash: createHash("sha256").update(grant).digest("hex"), userId: identity.id, expiresAt: new Date(Date.now() + 600_000) } });
          (await cookies()).set("piso-recovery", grant, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 600 });
          target = "/reset-password";
        } else {
          target = `${await destinationFor(result.data.user)}?verified=success`;
        }
      }
    }
  } catch { target = recovery ? "/reset-password?link=invalid" : "/verify-email?link=retry"; }
  // Destinations are fixed; query-string next/redirect values are never trusted.
  const response = NextResponse.redirect(new URL(target, appOrigin()), 303);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
