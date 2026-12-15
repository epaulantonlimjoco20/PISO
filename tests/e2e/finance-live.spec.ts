import { test, expect } from "@playwright/test";

// Real Supabase identity and migrated disposable PostgreSQL only. No production test-login bypass.
test("live account can track, transfer, edit, search and export funds", async ({ page }) => {
  test.skip(process.env.PISO_RUN_LIVE_E2E !== "1" || !process.env.PISO_E2E_EMAIL || !process.env.PISO_E2E_PASSWORD, "Requires an onboarded disposable Supabase account and migrated PostgreSQL.");
  test.setTimeout(120000);
  const suffix = Date.now().toString(); const cash = `E2E cash ${suffix}`; const gcash = `E2E GCash ${suffix}`;
  await page.goto("/login"); await page.getByLabel("Email address").fill(process.env.PISO_E2E_EMAIL!); await page.getByLabel("Password", { exact: true }).fill(process.env.PISO_E2E_PASSWORD!); await page.getByRole("button", { name: "Log in", exact: true }).click(); await expect(page).toHaveURL(/\/app$/);
  await page.goto("/app/wallets");
  for (const name of [cash, gcash]) {
    await page.getByRole("button", { name: "Add wallet", exact: true }).click(); const dialog = page.getByRole("dialog"); await dialog.getByLabel("Wallet name").fill(name); await dialog.getByLabel("Opening balance (PHP)").fill("0.00"); await dialog.getByRole("button", { name: "Create wallet" }).click(); await expect(dialog).not.toBeVisible(); await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await page.goto("/app/transactions");
  await page.getByRole("button", { name: "Add income", exact: true }).click(); let dialog = page.getByRole("dialog"); await dialog.getByLabel("Amount (PHP)").fill("2000"); await dialog.getByLabel("Destination wallet").selectOption({ label: cash }); await dialog.getByLabel("Category", { exact: true }).selectOption({ label: "Salary" }); await dialog.getByLabel("Source (optional)").fill(`Test salary ${suffix}`); await dialog.getByRole("button", { name: "Record income" }).click(); await expect(dialog).not.toBeVisible();
  await page.getByRole("button", { name: "Add expense", exact: true }).click(); dialog = page.getByRole("dialog"); await dialog.getByLabel("Amount (PHP)").fill("145"); await dialog.getByLabel("Source wallet").selectOption({ label: cash }); await dialog.getByLabel("Category", { exact: true }).selectOption({ label: "Food & Drinks" }); await dialog.getByLabel("Merchant or description (optional)").fill(`Lunch ${suffix}`); await dialog.getByRole("button", { name: "Record expense" }).click(); await expect(dialog).not.toBeVisible();
  await page.getByRole("button", { name: "Transfer", exact: true }).click(); dialog = page.getByRole("dialog"); await dialog.getByLabel("Amount (PHP)").fill("400"); await dialog.getByLabel("Source wallet").selectOption({ label: cash }); await dialog.getByLabel("Destination wallet").selectOption({ label: gcash }); await dialog.getByRole("checkbox").check(); await dialog.getByRole("button", { name: "Confirm transfer" }).click(); await expect(dialog).not.toBeVisible();
  await page.goto("/app/wallets"); const cashCard = page.locator("section.card").filter({ has: page.getByRole("link", { name: cash, exact: true }) }); const gcashCard = page.locator("section.card").filter({ has: page.getByRole("link", { name: gcash, exact: true }) }); await expect(cashCard).toContainText("₱1,455.00"); await expect(gcashCard).toContainText("₱400.00");
  await page.goto("/app/transactions"); await page.getByRole("searchbox").fill(`Lunch ${suffix}`); await page.getByRole("button", { name: "Apply filters" }).click(); await page.getByRole("link", { name: `Lunch ${suffix}`, exact: true }).click(); await page.getByLabel("Amount (PHP)").fill("150"); await page.getByRole("button", { name: "Save transaction" }).click(); await expect(page.getByRole("status")).toContainText("saved");
  await page.goto("/app/transactions"); await page.getByRole("searchbox").fill(suffix); await page.getByRole("button", { name: "Apply filters" }).click(); const download = page.waitForEvent("download"); await page.getByRole("button", { name: "Export CSV" }).click(); expect((await download).suggestedFilename()).toMatch(/\.csv$/);
  // Fixture financial records are intentionally retained for audit; use a disposable account.
});
