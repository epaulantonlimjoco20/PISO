import { cookies } from "next/headers";
import { createHash } from "node:crypto";
import { createAuthClient } from "@/lib/auth/server";
import { destinationFor } from "@/lib/auth/profile";
import { appOrigin,registrationEnabled } from "@/lib/auth/config";
import { enforceAuthRate } from "@/lib/security/rate-limit";
import { validateAuth, type AuthMode } from "@/lib/auth/validation";
import { enforceCooldown } from "@/lib/auth/throttle";
import { getDb } from "@/lib/db";
import { failure, json, readMutation, RequestError } from "@/lib/http";

export const runtime = "nodejs";
export async function POST(request: Request, context: { params: Promise<{ action: string }> }) {
  try {
    const input = await readMutation(request);
    const { action } = await context.params;
    const client = await createAuthClient(true);
    if (!client) throw new RequestError("Account services aren’t configured yet. Please try again later.", 503);
    if (action === "logout") {
      const { error } = await client.auth.signOut({ scope: "global" });
      if (error && error.status !== 401 && error.status !== 403) throw new RequestError("We couldn’t log you out. Please try again.", 503);
      (await cookies()).delete("piso-recovery");
      return json({ redirect: "/login" });
    }
    if (!["login", "signup", "forgot", "resend", "reset"].includes(action)) throw new RequestError("Page not found.", 404);
    if (!process.env.DATABASE_URL) throw new RequestError("Account storage isn’t configured yet. Please try again later.", 503);
    const mode = action as AuthMode;
    const fields = validateAuth(mode, input);
    if (Object.keys(fields).length) throw new RequestError("Please check the highlighted fields.", 400, fields);
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    const password = input.password as string;
    const callback = `${appOrigin()}/auth/callback`;
    if (mode === "login") {
      await enforceAuthRate(request,"login",email);
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error && (!error.status || error.status >= 500)) throw new RequestError("We couldn’t connect to account services. Please try again shortly.", 503);
      if (error || !data.user?.email_confirmed_at) throw new RequestError("We couldn’t sign you in. Check your details and confirm your email, or request a new verification link.", 401);
      return json({ redirect: await destinationFor(data.user) });
    }
    if (mode === "signup") {
      if(!registrationEnabled())throw new RequestError("Registration is not open yet. Existing members can log in.",503);
      await enforceAuthRate(request,"signup",email);
      await enforceCooldown("signup", email);
      const { data, error } = await client.auth.signUp({ email, password, options: { data: { display_name: (input.displayName as string).trim() }, emailRedirectTo: callback } });
      if (error && error.code !== "user_already_exists") {
        if (error.code === "weak_password") throw new RequestError("Choose a stronger password that meets the account password policy.", 400, { password: "Use a longer, unique passphrase." });
        throw new RequestError(error.status === 429 ? "Please wait before requesting another email." : "We couldn’t process registration. Try again shortly.", error.status === 429 ? 429 : 503);
      }
      if (data.session && data.user?.email_confirmed_at) return json({ redirect: await destinationFor(data.user) });
      return json({ redirect: "/verify-email", message: "If registration can proceed, a confirmation link will arrive in your inbox. You can also try logging in or resetting your password." });
    }
    if (mode === "forgot" || mode === "resend") {
      await enforceAuthRate(request,mode,email);
      await enforceCooldown(mode, email);
      const result = mode === "forgot"
        ? await client.auth.resetPasswordForEmail(email, { redirectTo: `${callback}?flow=recovery` })
        : await client.auth.resend({ type: "signup", email, options: { emailRedirectTo: callback } });
      if (result.error && (!result.error.status || result.error.status === 429 || result.error.status >= 500)) throw new RequestError("Email service is busy. Wait a minute and try again.", result.error.status === 429 ? 429 : 503);
      return json({ message: "If this address is eligible, an email will arrive shortly. Check your inbox and spam folder.", cooldown: 60 });
    }
    const { data, error } = await client.auth.getUser();
    if (error || !data.user?.email_confirmed_at) throw new RequestError("This reset session has expired. Request a new reset link.", 401);
    const cookieStore = await cookies();
    const grant = cookieStore.get("piso-recovery")?.value;
    if (!grant) throw new RequestError("Open a fresh password reset link first.", 401);
    const tokenHash = createHash("sha256").update(grant).digest("hex");
    const consumed = await getDb().recoveryGrant.deleteMany({ where: { tokenHash, userId: data.user.id, expiresAt: { gt: new Date() } } });
    cookieStore.delete("piso-recovery");
    if (consumed.count !== 1) throw new RequestError("This reset link has expired or was already used. Request another link.", 401);
    const updated = await client.auth.updateUser({ password });
    if (updated.error) throw new RequestError("The password could not be updated. Use a new reset link and a strong password different from your previous one.");
    await client.auth.signOut({ scope: "global" });
    return json({ redirect: "/login?reset=success" });
  } catch (error) { return failure(error); }
}
