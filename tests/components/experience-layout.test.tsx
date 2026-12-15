// @vitest-environment node
import { existsSync, readdirSync, readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { chromium, type Browser } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("next/navigation",()=>({usePathname:()=>"/app/bills",useRouter:()=>({refresh(){},replace(){}})}));
import { AccountShell } from "@/components/layout/account-shell";
import { BillForm } from "@/features/bills/forms";
import { ProfileForm } from "@/features/account/profile-form";
import { EntryHistory } from "@/features/finance/history-ui";
import type { EntryView } from "@/features/finance/read";
import { setupModalDialog } from "@/lib/dialog";
import { MarketingShell } from "@/components/layout/marketing-shell";
import HomePage from "@/app/(marketing)/page";
import InfoPage from "@/app/(marketing)/[page]/page";
import InstallPage from "@/app/(marketing)/install/page";
import { AuthPanel } from "@/components/layout/auth-panel";
import { AuthForm } from "@/components/auth/auth-form";
import { AccountDataPanel } from "@/features/account/data-panel";
import { OnboardingWizard } from "@/features/onboarding/wizard";
import { emptySetup } from "@/features/onboarding/domain";

const cssRoot=".next/static/chunks";
const channel=process.env.PISO_BROWSER_CHANNEL || (process.platform==="win32"&&existsSync("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe")?"msedge":undefined);
const available=existsSync(cssRoot)&&(!!channel||existsSync(chromium.executablePath()));
const wallet={id:"cash",userId:"fixture",name:"Cash for everyday expenses",type:"CASH" as const,openingBalanceCentavos:100000n,balanceCentavos:"100000",includeInSpendable:true,icon:"cash",archivedAt:null,version:0};
const options={wallets:[wallet],categories:[{id:"bills",name:"Bills and utilities",archivedAt:null}],reservations:[]};
const row:EntryView={id:"fixture",userId:"fixture",walletId:"cash",destinationWalletId:null,categoryId:"bills",type:"EXPENSE",amountCentavos:"123456789",merchant:"A long household internet and utility bill",note:"Synthetic layout fixture only",occurredAt:"2026-10-19",createdAt:"2026-10-19T00:00:00Z",deletedAt:null,version:0,previousBalanceCentavos:null,targetBalanceCentavos:null,walletName:wallet.name,destinationWalletName:null,categoryName:"Bills and utilities",categoryIcon:"wallet",categoryColor:"green"};

describe.skipIf(!available)("Phase 7 isolated real-browser experience fixtures",()=>{
  let browser:Browser,css="";
  beforeAll(async()=>{css=readdirSync(cssRoot).filter(file=>file.endsWith(".css")).map(file=>readFileSync(join(cssRoot,file),"utf8")).join("\n");browser=await chromium.launch({channel,headless:true});mkdirSync("test-results",{recursive:true});},30000);
  afterAll(async()=>{await browser?.close();},30000);
  for(const width of [320,768,1440])it(`reflows account-data controls and onboarding access at ${width}px`,async()=>{
    const page=await browser.newPage({viewport:{width,height:1000},reducedMotion:"reduce"});
    for(const theme of ["light","dark"]){
      const content=renderToStaticMarkup(<main className="account-data-page container"><h1>Account data and deletion</h1><AccountDataPanel request={{id:"10000000-0000-4000-8000-000000000001",userId:"fixture",status:"REQUESTED",version:0,attempts:0,requestedAt:"2026-10-19T00:00:00Z",startedAt:null,cancelledAt:null,completedAt:null,lastError:null}}/></main>);
      await page.setContent(`<!doctype html><html lang="en" data-theme="${theme}"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body>${content}</body></html>`);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      expect(await page.getByRole("button",{name:"Cancel deletion request"}).isVisible()).toBe(true);
      await page.screenshot({path:`test-results/phase8-account-${width}-${theme}.png`,fullPage:true});
    }
    const setup=renderToStaticMarkup(<OnboardingWizard displayName="Synthetic fixture" editing={false} initial={{payload:{...emptySetup,walletName:"Cash"},step:1,version:0,completed:false}}/>);
    await page.setContent(`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body>${setup}</body></html>`);
    expect(await page.getByRole("link",{name:"Account data",exact:true}).isVisible()).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.close();
  },30000);
  for(const [name,width] of [["mobile",320],["tablet",768],["desktop",1440]] as const) for(const theme of ["light","dark"] as const) it(`fits the ${theme} ${name} account shell, large amounts, bills and settings`,async()=>{
    const page=await browser.newPage({viewport:{width,height:1000},reducedMotion:"reduce"});
    const html=renderToStaticMarkup(<AccountShell displayName="A person with a very long display name" theme={theme==="dark"?"DARK":"LIGHT"} unreadCount={120}>
      <div className="page-heading finance-heading"><div><p className="eyebrow">ISOLATED TEST FIXTURE</p><h1>Your everyday money.</h1><p className="muted">Synthetic records used only for browser layout verification.</p></div></div>
      <div className="summary-grid">{["Income","Expenses","Net cash flow","Adjustments"].map(label=><section className="card summary-card" key={label}><p>{label}</p><strong className="money">₱1,234,567,890.00</strong></section>)}</div>
      <EntryHistory rows={[row]}/><section className="card settings-card"><h2 className="account-card-title">Add bill</h2><BillForm options={options} today="2026-10-19"/></section>
      <section className="card settings-card"><h2 className="account-card-title">Settings</h2><ProfileForm initial={{displayName:"Ana",timezone:"Asia/Manila",theme:theme.toUpperCase(),currency:"PHP",language:"en",hideBalances:false,notificationsEnabled:true}}/></section>
    </AccountShell>);
    await page.setContent(`<!doctype html><html lang="en" data-theme="${theme}"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body>${html}</body></html>`);
    await page.screenshot({path:`test-results/phase7-${name}-${theme}.png`,fullPage:true});
    await page.screenshot({path:`test-results/phase7-${name}-${theme}-top.png`});
    const overflow=await page.evaluate(()=>Array.from(document.querySelectorAll("body *")).filter(element=>element.getBoundingClientRect().right>innerWidth+1).map(element=>({tag:element.tagName,class:element.className,right:element.getBoundingClientRect().right})).slice(0,12));
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),JSON.stringify(overflow)).toBe(true);
    expect(await page.getByLabel("Bill amount (PHP)").evaluate(element=>element.getBoundingClientRect().height>=44)).toBe(true);
    if(width<768){expect(await page.getByRole("navigation",{name:"Mobile account navigation"}).isVisible()).toBe(true);expect(await page.getByRole("link",{name:"Quick Add transaction"}).isVisible()).toBe(true);expect(await page.locator(".bottom-nav").evaluate(element=>getComputedStyle(element).gridTemplateColumns.split(" ").length)).toBe(5);}
    else{expect(await page.getByRole("navigation",{name:"Account navigation"}).isVisible()).toBe(true);expect(await page.locator('.sidebar a[aria-current="page"]').textContent()).toBe("Bills");}
    expect(await page.locator("a a").count()).toBe(0);
    await page.screenshot({path:`test-results/phase7-${name}-${theme}.png`,fullPage:true});await page.close();
  },30000);
  it("supports native dialog keyboard containment, Escape and focus restoration",async()=>{
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const content=renderToStaticMarkup(<dialog className="finance-dialog" aria-labelledby="dialog-title"><header><h2 id="dialog-title">Record a bill</h2><button type="button" id="close">Close</button></header><BillForm options={options} today="2026-10-19"/></dialog>);
    await page.setContent(`<!doctype html><html lang="en"><head><style>${css}</style></head><body><button id="open">Open bill</button>${content}</body></html>`);
    await page.locator("#open").focus();
    await page.addScriptTag({content:`${setupModalDialog.toString()}; window.fixtureCleanup=setupModalDialog(document.querySelector('dialog'),document.getElementById('open'));`});
    for(let index=0;index<18;index++){await page.keyboard.press("Tab");expect(await page.locator("dialog").evaluate(element=>element.contains(document.activeElement))).toBe(true);}
    expect(await page.evaluate(()=>getComputedStyle(document.body).overflow)).toBe("hidden");
    await page.keyboard.press("Escape");expect(await page.locator("dialog").isVisible()).toBe(false);expect(await page.locator("#open").evaluate(element=>element===document.activeElement)).toBe(true);
    await page.close();
  },30000);
  for(const [name,width] of [["mobile",320],["tablet",768],["desktop",1440]] as const) it(`reflows all public information, install and auth panels on ${name}`,async()=>{
    const page=await browser.newPage({viewport:{width,height:1000},reducedMotion:"reduce"});
    for(const route of ["home","features","how-it-works","about","faq","privacy","terms","contact","install","auth"]) {
      const content=route==="home"?<HomePage/>:route==="install"?<InstallPage/>:route==="auth"?<AuthPanel title="Welcome back." description="A clearer picture of your money starts here."><AuthForm mode="login" enabled={false}/></AuthPanel>:await InfoPage({params:Promise.resolve({page:route})});
      const html=renderToStaticMarkup(route==="auth"?content:<MarketingShell>{content}</MarketingShell>);
      await page.setContent(`<!doctype html><html lang="en" data-theme="${name==="desktop"?"dark":"light"}"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body>${html}</body></html>`);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${route} at ${width}px`).toBe(true);
      expect(await page.locator("a a").count()).toBe(0);
      if(route!=="auth"&&width<768)expect(await page.getByRole("button",{name:"Open navigation",exact:true}).isVisible()).toBe(true);
      if(route==="home"){await page.screenshot({path:`test-results/phase7-website-${name}.png`,fullPage:true});await page.screenshot({path:`test-results/phase7-website-${name}-top.png`});}
    }
    await page.close();
  },30000);
});
