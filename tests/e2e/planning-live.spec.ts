import "dotenv/config";
import { test, expect } from "@playwright/test";

test("live budget cycle, reservations and non-mutating purchase simulation", async ({ page, request }, testInfo) => {
  test.skip(process.env.PISO_RUN_LIVE_E2E !== "1" || !process.env.PISO_E2E_EMAIL || !process.env.PISO_E2E_PASSWORD, "Requires a configured disposable account/database; planning fixtures remain audited.");
  const suffix = `${testInfo.project.name}-${Date.now()}`;
  await page.goto("/login"); await page.getByLabel("Email address").fill(process.env.PISO_E2E_EMAIL!); await page.getByLabel("Password", { exact: true }).fill(process.env.PISO_E2E_PASSWORD!); await page.getByRole("button", { name: "Log in", exact: true }).click(); await expect(page).toHaveURL(/\/app$/);
  await page.goto("/app/wallets"); await page.getByRole("button", { name: "Add wallet", exact: true }).click(); let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Wallet name").fill(`Planning ${suffix}`); await dialog.getByLabel("Opening balance (PHP)").fill("1000"); await dialog.getByRole("button", { name: "Create wallet" }).click(); await expect(dialog).not.toBeVisible();
  await page.goto("/app/budgets");
  // One global active cycle per disposable owner; close it if an earlier fixture left one.
  if (await page.getByRole("button", { name: "Close cycle", exact: true }).count()) {
    await page.getByRole("button", { name: "Close cycle", exact: true }).click(); dialog = page.getByRole("dialog"); await dialog.getByRole("checkbox").check(); await dialog.getByRole("button", { name: "Close cycle", exact: true }).click(); await expect(dialog).not.toBeVisible();
  }
  await page.getByRole("button", { name: "Create budget cycle", exact: true }).click(); dialog = page.getByRole("dialog"); await dialog.getByLabel("Cycle name").fill(`Cycle ${suffix}`);
  for (const checkbox of await dialog.locator('input[name="walletIds"]').all()) await checkbox.uncheck(); await dialog.getByLabel(`Planning ${suffix}`, { exact: true }).check();
  await dialog.getByRole("button", { name: "Start budget cycle" }).click(); await expect(dialog).not.toBeVisible();
  await page.getByRole("button", { name: "Add reservation", exact: true }).click(); dialog = page.getByRole("dialog"); await dialog.getByLabel("Reservation name").fill(`Rent ${suffix}`); await dialog.getByLabel("Funding wallet").selectOption({ label: `Planning ${suffix}` }); await dialog.getByLabel("Planned amount (PHP)").fill("800"); await dialog.getByLabel("Funded amount (PHP)").fill("600"); await dialog.getByRole("button", { name: "Create reservation" }).click(); await expect(dialog).not.toBeVisible();
  const guide = page.locator(".planning-guide"); await expect(guide).toContainText("₱400.00");
  await page.goto("/app/affordability"); await page.getByLabel("Item name").fill("Test shoes"); await page.getByLabel("Item price (PHP)").fill("500"); await page.getByLabel("Source wallet").selectOption({ label: `Planning ${suffix}` }); await page.getByRole("button", { name: "Check this purchase" }).click(); await expect(page.getByRole("heading", { name: "Would require reserved funds" })).toBeVisible();
  await page.goto("/app/wallets"); const card = page.locator("section.card").filter({ has: page.getByRole("link", { name: `Planning ${suffix}`, exact: true }) }); await expect(card).toContainText("₱1,000.00");
  await page.goto("/app/budgets"); const reservation = page.locator(".planning-reservations > section").filter({ hasText: `Rent ${suffix}` }); await reservation.getByRole("button", { name: "Release reservation", exact: true }).click(); dialog = page.getByRole("dialog"); await dialog.getByRole("checkbox").check(); await dialog.getByRole("button", { name: "Release reservation", exact: true }).click(); await expect(dialog).not.toBeVisible(); await expect(page.locator(".planning-guide")).toContainText("₱1,000.00");
  // The independent anonymous request context cannot read or mutate planning data.
  expect((await request.post("/api/planning/simulate", { data: { name: "Foreign", price: "1", walletId: "10000000-0000-4000-8000-000000000001" }, headers: { origin: "http://127.0.0.1:3000" } })).status()).toBe(401);
  await page.getByRole("button", { name: "Close cycle", exact: true }).click(); dialog = page.getByRole("dialog"); await dialog.getByRole("checkbox").check(); await dialog.getByRole("button", { name: "Close cycle", exact: true }).click(); await expect(dialog).not.toBeVisible(); await expect(page.getByRole("link", { name: new RegExp(`Cycle ${suffix}`) })).toBeVisible();
});
