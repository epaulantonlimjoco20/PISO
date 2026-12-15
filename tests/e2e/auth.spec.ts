import { test, expect } from "@playwright/test";

test("all account routes reject anonymous navigation", async ({ page }) => {
  for (const route of ["/app", "/app/wallets", "/app/transactions", "/app/settings", "/app/budgets", "/app/savings", "/app/bills", "/app/affordability", "/app/insights", "/account/data", "/onboarding"]) {
    await page.goto(route); await expect(page).toHaveURL(/\/login$/);
  }
});
test("anonymous API mutations fail independently of page protection", async ({ request }) => {
  for (const endpoint of ["/api/profile", "/api/onboarding", "/api/finance", "/api/finance/category-suggestion", "/api/planning", "/api/planning/simulate", "/api/targets", "/api/bills", "/api/notifications", "/api/account/export", "/api/account/deletion"]) {
    const response = await request.post(endpoint, { data: { userId: "someone-else" }, headers: { origin: "http://127.0.0.1:3000" } });
    expect(response.status()).toBe(401);
  }
});
test("invalid reset and verification links have clear recovery paths", async ({ page }) => {
  await page.goto("/auth/confirm?token_hash=invalid&type=recovery&next=https://attacker.example");
  await expect(page).toHaveURL(/\/reset-password\?link=invalid$/);
  await expect(page.getByRole("link", { name: "Request a new reset link" })).toBeVisible();
  await page.goto("/auth/confirm?token_hash=invalid&type=signup");
  await expect(page).toHaveURL(/\/verify-email\?link=invalid$/);
});
test("auth forms have keyboard-accessible navigation and labeled fields", async ({ page }) => {
  await page.goto("/login");
  await page.keyboard.press("Tab"); await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.getByRole("link", { name: "Forgot password?" }).focus(); await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/forgot-password$/); await expect(page.getByLabel("Email address")).toBeVisible();
});
