import {test,expect} from "@playwright/test";
test("disposable account can export its full snapshot and request then cancel deletion",async({page})=>{
  test.skip(process.env.PISO_RUN_LIVE_E2E!=="1"||!process.env.PISO_E2E_EMAIL||!process.env.PISO_E2E_PASSWORD,"Requires an explicitly disposable staging identity. Does not process deletion.");
  await page.goto("/login");await page.getByLabel("Email address").fill(process.env.PISO_E2E_EMAIL!);await page.getByLabel("Password",{exact:true}).fill(process.env.PISO_E2E_PASSWORD!);await page.getByRole("button",{name:"Log in",exact:true}).click();await expect(page).toHaveURL(/\/app$/);
  await page.goto("/account/data");const download=page.waitForEvent("download");await page.getByRole("button",{name:"Download account data (JSON)"}).click();expect((await download).suggestedFilename()).toBe("piso-account.json");
  await page.getByLabel("Type DELETE MY ACCOUNT").fill("DELETE MY ACCOUNT");await page.getByRole("button",{name:"Submit deletion request"}).click();await expect(page.getByRole("button",{name:"Cancel deletion request"})).toBeVisible();await page.getByRole("button",{name:"Cancel deletion request"}).click();await expect(page.getByRole("button",{name:"Submit deletion request"})).toBeVisible();
});
