import { expect, test, type Page } from "@playwright/test";

async function navigate(page: Page, name: string) {
  const sidebar = page.getByRole("navigation", { name: "Preview navigation" });
  if (await sidebar.isVisible()) await sidebar.getByRole("link", { name, exact: true }).click();
  else {
    await page.locator(".more-nav summary").click();
    await page.locator(".more-panel").getByRole("link", { name, exact: true }).click();
  }
}

test("preview planning links work and sample changes stay consistent across pages", async ({ page }) => {
  test.setTimeout(120000);
  await page.goto("/preview");
  await navigate(page, "Budgets");
  await expect(page.getByRole("heading", { name: "Make your money last." })).toBeVisible();
  await page.getByLabel("Limit (PHP)", { exact: true }).fill("100");
  await page.getByRole("button", { name: "Save category limit" }).click();
  await expect(page.getByText("Over the category limit", { exact: true })).toBeVisible();
  await navigate(page, "Savings goals");
  const goal = page.locator("section.card").filter({ has: page.getByRole("heading", { name: "New laptop", exact: true }) });
  await goal.getByLabel("Amount (PHP)", { exact: true }).fill("500");
  await goal.getByRole("button", { name: "Update allocation" }).click();
  await expect(goal.locator(".demo-amount")).toContainText("2,500.00");
  await navigate(page, "Bills");
  const rent = page.locator("section.card").filter({ has: page.getByRole("heading", { name: "Room rent", exact: true }) });
  await rent.getByText("Mark as paid", { exact: true }).click();
  await rent.getByRole("button", { name: "Confirm payment for Room rent" }).click();
  await expect(rent).toHaveCount(0);
  await page.getByLabel("Show bills").selectOption("paid");
  await expect(page.getByRole("heading", { name: "Room rent", exact: true })).toBeVisible();
  await navigate(page, "Insights");
  await expect(page.getByRole("heading", { name: "See the bigger picture." })).toBeVisible();
  await expect(page.getByText("Room rent", { exact: true })).toBeVisible();
  await page.getByLabel("Report wallet").selectOption("Cash");
  await expect(page.getByText("Room rent", { exact: true })).toHaveCount(0);
  await navigate(page, "Affordability");
  await page.getByLabel("Item name", { exact: true }).fill("Headphones");
  await page.getByLabel("Price (PHP)", { exact: true }).fill("999999");
  await page.getByRole("button", { name: "Check this purchase" }).click();
  await expect(page.getByRole("heading", { name: "Exceeds this wallet’s balance", exact: true })).toBeVisible();
  await navigate(page, "Preferences");
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await navigate(page, "Bills");
  await expect(page.getByRole("heading", { name: "Room rent", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Hide monetary values", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Hide monetary values", exact: true }).click();
  await expect(page.locator(".demo-amount").first()).toContainText("••••••");
});

test("all new preview sections fit narrow screens and survive a direct reload", async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 320, height: 850 });
  for (const route of ["budgets", "savings", "bills", "affordability", "insights"]) {
    const response = await page.goto(`/preview/${route}`);
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route).toBe(true);
    await page.locator(".more-nav summary").click();
    await expect(page.locator(".more-panel").getByRole("link", { name: "Insights", exact: true })).toBeVisible();
    await page.locator(".more-panel").getByRole("link", { name: "Insights", exact: true }).click();
    await expect(page.locator(".more-panel")).not.toBeVisible();
  }
});
