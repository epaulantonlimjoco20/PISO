import { redirect } from "next/navigation";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { AuthPanel } from "@/components/layout/auth-panel";
import { AuthForm } from "./auth-form";
import { currentUser } from "@/lib/auth/server";
import { destinationFor } from "@/lib/auth/profile";
import { getAuthConfig, registrationEnabled } from "@/lib/auth/config";
import { getDb } from "@/lib/db";
import type { AuthMode } from "@/lib/auth/validation";
import Link from "next/link";

const copy: Record<AuthMode, [string, string]> = {
  login: ["Welcome back.", "A clearer picture of your money starts here."],
  signup: ["Make yourself at home.", "Your next chapter with money starts here."],
  forgot: ["Let’s get you back in.", "We’ll send you a link to choose a new password."],
  reset: ["A fresh start.", "Choose a new password for your PISO account."],
  resend: ["Check your inbox.", "Confirm your email to open your personal money space."],
};
export async function AuthScreen({ mode, query = {} }: { mode: AuthMode; query?: Record<string, string | string[] | undefined> }) {
  const identity = await currentUser();
  if (identity && (mode === "login" || mode === "signup")) redirect(await destinationFor(identity));
  let enabled = !!getAuthConfig() && !!process.env.DATABASE_URL;
  let notice = mode === "login" && query.reset === "success" ? "Password updated. Log in with your new password." : undefined;
  if(mode === "signup" && !registrationEnabled()){enabled=false;notice="Registration is not open yet. Existing members can log in.";}
  if (mode === "resend") notice = query.verified === "success" ? "Email confirmed. Your account is ready to continue." : query.link === "retry" ? "Your email link was processed, but account setup couldn’t finish. Try logging in again." : query.link === "invalid" ? "That verification link is invalid, expired, or already used. Request a new one below." : "If registration can proceed, a verification email will arrive. Check spam too, or request another link below.";
  if (mode === "reset") {
    const token = (await cookies()).get("piso-recovery")?.value;
    let valid = false;
    if (identity && token && enabled && query.link !== "invalid") {
      try { valid = !!await getDb().recoveryGrant.findFirst({ where: { tokenHash: createHash("sha256").update(token).digest("hex"), userId: identity.id, expiresAt: { gt: new Date() } } }); } catch { /* Unavailable database cannot authorize a reset. */ }
    }
    enabled = enabled && valid;
    if (!valid) return <AuthPanel title={copy.reset[0]} description={copy.reset[1]}><p className="notice" role="alert">Open a valid password reset email first. This link may have expired or already been used.</p><p className="auth-bottom"><Link href="/forgot-password" className="text-link">Request a new reset link</Link></p></AuthPanel>;
  }
  return <AuthPanel title={copy[mode][0]} description={copy[mode][1]}>{mode === "resend" && identity && <p className="notice"><Link href={await destinationFor(identity)} className="text-link">Continue to your money space →</Link></p>}<AuthForm mode={mode} enabled={enabled} notice={notice} /></AuthPanel>;
}
