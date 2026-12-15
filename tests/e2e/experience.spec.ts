import { test, expect } from "@playwright/test";

test("mobile navigation traps focus, closes with Escape, and reaches install guidance", async ({ page }) => {
  await page.setViewportSize({width:390,height:844}); await page.goto("/");
  const trigger=page.getByRole("button",{name:"Open navigation",exact:true}); await trigger.click();
  const drawer=page.getByRole("dialog",{name:"Explore PISO"}); await expect(drawer).toBeVisible();
  for (let index=0;index<12;index++) { await page.keyboard.press("Tab"); expect(await drawer.evaluate(element => element.contains(document.activeElement))).toBe(true); }
  await page.keyboard.press("Escape"); await expect(drawer).not.toBeVisible(); await expect(trigger).toBeFocused();
  await trigger.click(); await drawer.getByRole("link",{name:"Install PISO"}).click();
  await expect(page).toHaveURL(/\/install$/); await expect(page.getByRole("heading",{name:"On iPhone or iPad"})).toBeVisible();
});

test("sun/moon toggle persists, honors existing system preferences, and respects reduced motion", async ({ page }) => {
  await page.addInitScript(() => { if(!localStorage.getItem("piso-theme")) localStorage.setItem("piso-theme","system"); });
  await page.emulateMedia({colorScheme:"light",reducedMotion:"reduce"});
  await page.goto("/");
  await expect(page.getByRole("combobox",{name:"Appearance",exact:true})).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Switch to dark mode"})).toBeVisible();
  await page.emulateMedia({colorScheme:"dark"});
  await expect(page.getByRole("button",{name:"Switch to light mode"})).toBeVisible();
  await page.emulateMedia({colorScheme:"light"});
  await page.getByRole("button",{name:"Switch to dark mode"}).click();
  await page.reload(); await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
  expect(await page.locator(".hero-actions .button").first().evaluate(element => getComputedStyle(element).transitionDuration)).toBe("0s");
  const toggle=page.getByRole("button",{name:"Switch to light mode"});
  await toggle.focus(); await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme","light");
  await page.reload(); await expect(page.locator("html")).toHaveAttribute("data-theme","light");
});

test("manifest, icons, metadata and footer destinations are available", async ({ page, request }) => {
  await page.goto("/"); const manifestLink=page.locator('link[rel="manifest"]'); await expect(manifestLink).toHaveAttribute("href","/manifest.webmanifest");
  const response=await request.get("/manifest.webmanifest"); expect(response.ok()).toBe(true);
  const manifest=await response.json(); expect(manifest).toMatchObject({short_name:"PISO",display:"standalone",start_url:"/app",scope:"/"});
  for (const icon of manifest.icons) { const image=await request.get(icon.src); expect(image.ok()).toBe(true); expect(image.headers()["content-type"]).toContain("image/png"); }
  for (const href of await page.locator(".footer a").evaluateAll(links => [...new Set(links.map(link => (link as HTMLAnchorElement).pathname))])) expect((await request.get(href)).ok()).toBe(true);
  const canonical=await page.locator('link[rel="canonical"]').getAttribute("href");
  expect(canonical).toBeTruthy();
  expect(new URL(canonical!).href).toBe(new URL("/",page.url()).href);
  const sw=await request.get("/sw.js"); expect(sw.headers()["cache-control"]).toContain("no-store");
});

test("public and authentication pages reflow without page overflow", async ({ page }) => {
  test.setTimeout(120000);
  for (const width of [320,768,1440]) {
    await page.setViewportSize({width,height:900});
    for (const route of ["/","/features","/how-it-works","/about","/faq","/privacy","/terms","/contact","/install","/signup","/login","/forgot-password","/reset-password","/verify-email","/preview","/preview/wallets","/preview/transactions","/preview/preferences"]) {
      await page.goto(route); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),`${route} at ${width}px`).toBe(true);
    }
  }
});

test("production worker serves a generic offline fallback and caches no private records", async ({ page, context }) => {
  test.skip(process.env.PISO_E2E_PRODUCTION !== "1","Service worker is deliberately registered only in production builds.");
  await page.goto("/install"); await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await expect(page.getByText(/Displayed records may be out of date/)).toBeVisible();
  await page.goto("/app/wallets?offline-check=1",{waitUntil:"domcontentloaded"});
  await expect(page.getByRole("heading",{name:"A little pause. Your money stays private."})).toBeVisible();
  const paths=await page.evaluate(async () => { const result:string[]=[]; for(const name of await caches.keys()) for(const request of await (await caches.open(name)).keys()) result.push(new URL(request.url).pathname); return result; });
  expect(paths.length).toBeGreaterThan(0); expect(paths.every(path => path === "/offline.html" || path.startsWith("/icons/"))).toBe(true);
  await context.setOffline(false); await expect(page.getByRole("status")).toContainText("online again");
  await page.getByRole("link",{name:"Go to website"}).click(); await expect(page.getByRole("heading",{name:/Good things start with a money plan/})).toBeVisible();
});
