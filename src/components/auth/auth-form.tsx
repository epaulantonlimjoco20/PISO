"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PasswordField } from "./password-field";
import { validateAuth, type AuthMode, type FieldErrors } from "@/lib/auth/validation";

const labels: Record<AuthMode, string> = { login: "Log in", signup: "Create account", forgot: "Send reset link", resend: "Resend verification email", reset: "Save new password" };
export function AuthForm({ mode, enabled, notice }: { mode: AuthMode; enabled: boolean; notice?: string }) {
  const [fields, setFields] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState(notice || "");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const locked = useRef(false);
  const feedback = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!cooldown) return; const timer = setTimeout(() => setCooldown(value => value - 1), 1000); return () => clearTimeout(timer); }, [cooldown]);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current || cooldown > 0) return;
    const input = Object.fromEntries(new FormData(event.currentTarget));
    const errors = validateAuth(mode, input);
    setFields(errors); setError(""); setMessage("");
    if (Object.keys(errors).length) { setError("Please check the highlighted fields."); feedback.current?.focus(); return; }
    locked.current = true; setBusy(true);
    try {
      const response = await fetch(`/auth/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
      const result = await response.json();
      if (!response.ok) { setFields(result.fields || {}); setError(result.error || "Please try again."); if (response.status === 429) setCooldown(60); feedback.current?.focus(); }
      else if (result.redirect) window.location.assign(result.redirect);
      else { setMessage(result.message); setCooldown(result.cooldown || 0); }
    } catch { setError("We couldn’t connect. Check your internet connection and try again."); }
    finally { locked.current = false; setBusy(false); }
  }
  return <>
    {!enabled && <p className="notice" role="status">Account services aren’t configured yet. Please try again later.</p>}
    <div tabIndex={-1} ref={feedback}>{error && <p className="form-error" role="alert">{error}</p>}{message && <p className="notice" role="status">{message}</p>}</div>
    <form onSubmit={submit} noValidate aria-label={`${labels[mode]} form`}><fieldset disabled={!enabled || busy} className="form-fields">
      {mode === "signup" && <div className="field"><label htmlFor="displayName">Display name</label><input id="displayName" name="displayName" autoComplete="nickname" maxLength={80} required aria-invalid={!!fields.displayName} aria-describedby={fields.displayName ? "displayName-error" : undefined} />{fields.displayName && <span id="displayName-error" className="field-error">{fields.displayName}</span>}</div>}
      {mode !== "reset" && <div className="field"><label htmlFor="email">Email address</label><input id="email" name="email" type="email" autoComplete="email" inputMode="email" maxLength={254} required aria-invalid={!!fields.email} aria-describedby={fields.email ? "email-error" : undefined} placeholder="you@example.com" />{fields.email && <span id="email-error" className="field-error">{fields.email}</span>}</div>}
      {["login", "signup", "reset"].includes(mode) && <PasswordField name="password" label={mode === "reset" ? "New password" : "Password"} autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "login" ? 1 : 12} error={fields.password} />}
      {(mode === "signup" || mode === "reset") && <><p className="muted text-xs">Use 12–128 characters. Choose a long, unique passphrase.</p><PasswordField name="confirmPassword" label="Confirm password" error={fields.confirmPassword} /></>}
      <Button type="submit" disabled={!enabled || busy || cooldown > 0} className="w-full">{busy && <LoaderCircle size={16} className="loading-spin" />}{busy ? "Please wait…" : cooldown > 0 ? `Try again in ${cooldown}s` : labels[mode]}</Button>
    </fieldset></form>
    {mode === "login" && <p className="auth-bottom"><Link href="/forgot-password" className="text-link">Forgot password?</Link> · <Link href="/verify-email" className="text-link">Verify email</Link></p>}
    <p className="auth-bottom">{mode === "signup" ? "Already have an account? " : mode === "login" ? "New to PISO? " : "Ready to sign in? "}<Link href={mode === "login" ? "/signup" : "/login"} className="text-link">{mode === "login" ? "Create an account" : "Log in"}</Link></p>
  </>;
}
