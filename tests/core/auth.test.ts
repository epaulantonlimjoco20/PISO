import { test } from "node:test";
import assert from "node:assert/strict";
import { validateAuth, accountDestination, sameOrigin, isProtectedPath } from "../../src/lib/auth/validation.ts";
import { validateProfile } from "../../src/features/account/validation.ts";

test("registration validates all required fields and confirmation", () => {
  assert.deepEqual(Object.keys(validateAuth("signup", {})).sort(), ["confirmPassword", "displayName", "email", "password"]);
  const fields = validateAuth("signup", { displayName: "Ana", email: "invalid", password: "short", confirmPassword: "different" });
  assert.ok(fields.email && fields.password && fields.confirmPassword);
  assert.deepEqual(validateAuth("signup", { displayName: "Ana", email: "ana@example.com", password: "a long unique passphrase", confirmPassword: "a long unique passphrase" }), {});
});
test("login accepts existing short provider passwords but never empty ones", () => {
  assert.deepEqual(validateAuth("login", { email: "ana@example.com", password: "oldpass" }), {});
  assert.ok(validateAuth("login", { email: "ana@example.com", password: "" }).password);
});
test("server rejects malformed types, overlong names and passwords", () => {
  assert.ok(validateAuth("signup", { displayName: "x".repeat(81), email: ["a@example.com"], password: "x".repeat(129), confirmPassword: "" }).displayName);
  assert.ok(validateAuth("forgot", { email: "a@example.com\nattacker" }).email);
});
test("reset validates new passwords without requiring email", () => {
  assert.deepEqual(validateAuth("reset", { password: "a new long passphrase", confirmPassword: "a new long passphrase" }), {});
  assert.ok(validateAuth("reset", { password: "x", confirmPassword: "y" }).password);
});
test("email request validation is identical for existing and unknown addresses", () => {
  for (const mode of ["resend", "forgot"] as const) {
    assert.deepEqual(validateAuth(mode, { email: "nobody@example.com" }), {});
    assert.ok(validateAuth(mode, { email: "" }).email);
  }
});
test("post-auth routing depends on saved onboarding completion", () => {
  assert.equal(accountDestination(false), "/onboarding");
  assert.equal(accountDestination(true), "/app");
});
test("every account route and nested route is protected, marketing and preview stay public", () => {
  for (const route of ["/app", "/app/wallets/123", "/account/data", "/onboarding", "/settings", "/dashboard", "/transactions", "/wallets", "/budgets", "/savings", "/bills", "/affordability", "/insights"]) assert.equal(isProtectedPath(route), true, route);
  for (const route of ["/", "/preview", "/preview/wallets", "/login", "/signup", "/forgot-password", "/reset-password", "/privacy", "/faq", "/application"]) assert.equal(isProtectedPath(route), false, route);
});
test("mutations reject missing, malformed and cross-site origins", () => {
  assert.equal(sameOrigin("https://piso.example", "https://piso.example"), true);
  for (const origin of [null, "null", "https://piso.example.attacker.com", "http://piso.example", "https://attacker.com"]) assert.equal(sameOrigin(origin, "https://piso.example"), false);
});
test("profile preferences validate display name, enums and booleans server-side", () => {
  const valid = { displayName: "Ana", timezone: "Asia/Manila", currency: "PHP", language: "en", theme: "LIGHT", hideBalances: false, notificationsEnabled: true };
  assert.deepEqual(validateProfile(valid), {});
  const fields = validateProfile({ ...valid, displayName: " ", currency: "USD", language: "xx", theme: "unknown", timezone: "bad", hideBalances: "false" });
  assert.equal(Object.keys(fields).length, 6);
});
