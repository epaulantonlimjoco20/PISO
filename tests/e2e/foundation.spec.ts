import { test, expect } from "@playwright/test";

test("public pages remain available and registration handles missing services",async({page})=>{
  for(const route of ["/","/features","/how-it-works","/about","/faq","/privacy","/terms","/contact"]) {
    const response=await page.goto(route);
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1")).toBeVisible();
  }
  await page.goto("/register");
  await expect(page).toHaveURL(/\/signup$/);
  await expect(page.getByRole("heading",{name:"Make yourself at home."})).toBeVisible();
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.DATABASE_URL) await expect(page.getByRole("button",{name:"Create account",exact:true})).toBeDisabled();
});
test("private account route redirects unauthenticated visitors",async({page})=>{
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading",{name:"Welcome back."})).toBeVisible();
});
test("preview privacy hides values across navigation and theme persists",async({page})=>{
  await page.goto("/preview");
  await expect(page.getByRole("heading",{name:"A fresh view of your money."})).toBeVisible();
  await page.getByRole("button",{name:"Hide monetary values",exact:true}).click();
  await expect(page.getByText("₱37,536.00",{exact:true})).toHaveCount(0);
  await expect(page.getByText("Chart hidden while monetary values are private.")).toBeVisible();
  await page.goto("/preview/preferences");
  await page.getByRole("button",{name:"Switch to dark mode"}).first().click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
  await expect(page.getByRole("switch")).toHaveAttribute("aria-checked","true");
});
test("filters real sample rows and clears an empty result",async({page})=>{
  await page.goto("/preview/transactions?wallet=GCash");
  await expect(page.getByRole("combobox",{name:"Wallet",exact:true})).toHaveValue("GCash");
  await page.getByRole("searchbox").fill("unmatched search");
  await expect(page.getByText("No matching transactions")).toBeVisible();
  await page.getByRole("button",{name:/Clear/}).click();
  await expect(page.getByText("Lunch at the canteen",{exact:true})).toBeVisible();
});
test("layouts fit representative narrow and wide viewports",async({page})=>{
  test.setTimeout(120000); // This journey navigates 45 pages across five viewport sizes.
  for(const width of [320,480,768,1024,1440]){
    await page.setViewportSize({width,height:900});
    for(const route of ["/","/preview","/preview/wallets","/preview/preferences","/signup","/login","/forgot-password","/reset-password","/verify-email"]){
      await page.goto(route);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    }
  }
});
