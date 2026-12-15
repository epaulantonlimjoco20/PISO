import { test, expect } from "@playwright/test";

test("sample suggestions require acceptance, allow overrides and reveal no account history", async ({ page }) => {
  const browserErrors: string[] = [];
  page.on("pageerror", error => browserErrors.push(error.message));
  let apiRequests = 0;
  page.on("request", request => { if (new URL(request.url()).pathname.startsWith("/api/finance")) apiRequests++; });
  await page.goto("/preview/category-suggestions");
  await expect(page.getByText(/four synthetic expenses/)).toBeVisible();
  const category = page.getByRole("combobox", { name: "Category", exact: true });
  await page.getByRole("button", { name: "Suggest category" }).click();
  await expect(page.getByRole("button", { name: "Use suggestion" })).toBeVisible(); await expect(category).toHaveValue("");
  await page.screenshot({ path: `test-results/phase9-suggestions-${test.info().project.name}.png`, fullPage: true });
  await page.getByRole("button", { name: "Use suggestion" }).focus(); await page.keyboard.press("Enter"); await expect(category).toHaveValue("sample-food"); await expect(category).toBeFocused();
  await category.selectOption("sample-groceries"); await expect(category).toHaveValue("sample-groceries");
  await page.getByRole("textbox", { name: "Merchant or description" }).fill("An unknown merchant"); await page.getByRole("button", { name: "Suggest category" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Not enough consistent" })).toBeVisible(); await expect(category).toHaveValue("sample-groceries");
  expect(apiRequests).toBe(0); expect(await page.locator('button[type="submit"]').count()).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(browserErrors).toEqual([]);
});

test("category suggestion endpoint independently rejects anonymous calls", async ({ request }) => {
  const response = await request.post("/api/finance/category-suggestion", { data: { merchant: "Sample Cafe", userId: "forged" }, headers: { origin: "http://localhost:3000" } });
  expect(response.status()).toBe(401); expect(response.headers()["cache-control"]).toContain("no-store");
});
