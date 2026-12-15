export type AuthMode = "login" | "signup" | "forgot" | "resend" | "reset";
export type FieldErrors = Record<string, string>;
export const PASSWORD_MIN_LENGTH = 12;

/** Pure validation shared by forms, endpoints and dependency-free tests. */
export function validateAuth(mode: AuthMode, input: Record<string, unknown>): FieldErrors {
  const errors: FieldErrors = {};
  if (mode !== "reset") {
    if (typeof input.email !== "string" || input.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) errors.email = "Enter a valid email address.";
  }
  if (mode === "signup" && (typeof input.displayName !== "string" || !input.displayName.trim() || input.displayName.trim().length > 80)) errors.displayName = "Enter a display name of 1–80 characters.";
  if (mode === "login" || mode === "signup" || mode === "reset") {
    if (typeof input.password !== "string" || input.password.length < (mode === "login" ? 1 : PASSWORD_MIN_LENGTH) || input.password.length > 128) errors.password = mode === "login" ? "Enter your password." : "Use 12–128 characters. A long, unique passphrase works well.";
    if (mode !== "login" && (typeof input.confirmPassword !== "string" || !input.confirmPassword || input.confirmPassword !== input.password)) errors.confirmPassword = "Your passwords must match.";
  }
  return errors;
}

export function accountDestination(onboarded: boolean): "/app" | "/onboarding" {
  return onboarded ? "/app" : "/onboarding";
}

export function sameOrigin(origin: string | null, configuredOrigin: string): boolean {
  try { return origin !== null && new URL(origin).origin === new URL(configuredOrigin).origin; } catch { return false; }
}

export function isProtectedPath(path: string) {
  return ["/app", "/account", "/onboarding", "/dashboard", "/transactions", "/wallets", "/budgets", "/savings", "/bills", "/affordability", "/insights", "/settings"].some(prefix => path === prefix || path.startsWith(`${prefix}/`));
}
