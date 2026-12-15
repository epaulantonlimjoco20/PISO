// @vitest-environment node
import { existsSync, readdirSync, readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { chromium, type Browser } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {}, replace() {} }) }));
import { WalletCreateButton, EntryForm, WalletForm } from "@/features/finance/forms";
import { EntryHistory } from "@/features/finance/history-ui";
import type { FinanceOptions, EntryView } from "@/features/finance/read";
import { CycleForm, ReservationForm } from "@/features/planning/forms";
import { DailyGuide } from "@/features/planning/guide";
import { PurchaseSimulator } from "@/features/planning/simulator";
import { BudgetCard, GoalCard } from "@/features/targets/cards";
import { CategoryBudgetForm, GoalForm, AllocationForm } from "@/features/targets/forms";

import { BillForm } from "@/features/bills/forms";
import { NoticePreferenceForm } from "@/features/notifications/forms";

const cssRoot = ".next/static/chunks";
const channel = process.env.PISO_BROWSER_CHANNEL || (process.platform === "win32" && existsSync("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe") ? "msedge" : undefined);
const available = existsSync(cssRoot) && (!!channel || existsSync(chromium.executablePath()));
const options: FinanceOptions = { wallets: [{ id: "cash", userId: "fixture", name: "Cash", type: "CASH", openingBalanceCentavos: 200000n, balanceCentavos: "200000", includeInSpendable: true, icon: "cash", archivedAt: null, version: 0 }], categories: [{ id: "food", userId: "fixture", name: "Food & Drinks", isIncome: false, icon: "food", color: "green", archivedAt: null, version: 0 }], today: "2026-10-15", hideBalances: false };
const row: EntryView = { id: "fixture-transaction", userId: "fixture", walletId: "cash", destinationWalletId: null, categoryId: "food", type: "EXPENSE", amountCentavos: "14500", merchant: "Layout fixture lunch", note: "Explicit browser layout test fixture", occurredAt: "2026-10-15", createdAt: "2026-10-15T00:00:00Z", deletedAt: null, version: 0, previousBalanceCentavos: null, targetBalanceCentavos: null, walletName: "Cash", destinationWalletName: null, categoryName: "Food & Drinks", categoryIcon: "food", categoryColor: "green" };
describe.skipIf(!available)("real-browser financial layout fixtures (no live account)", () => {
  let browser: Browser; let css = "";
  beforeAll(async () => { css = readdirSync(cssRoot).filter(file => file.endsWith(".css")).map(file => readFileSync(join(cssRoot, file), "utf8")).join("\n"); browser = await chromium.launch({ channel, headless: true }); mkdirSync("test-results", { recursive: true }); }, 30000);
  afterAll(async () => { await browser?.close(); });
  for (const [name, width] of [["mobile", 320], ["tablet", 768], ["desktop", 1440]] as const) it(`fits ${name} forms and history with visible wallet actions`, async () => {
    const page = await browser.newPage({ viewport: { width, height: 1100 } });
    const html = renderToStaticMarkup(<div className="app-frame account-frame"><aside className="sidebar"><p>PISO test fixture</p></aside><div className="app-main"><main className="dashboard-content"><div className="page-heading finance-heading"><div><h1>Your wallets.</h1><p>Isolated layout fixture</p></div><WalletCreateButton /></div><section className="card settings-card"><h2 className="account-card-title">Create a wallet</h2><WalletForm /></section><section className="card settings-card"><h2 className="account-card-title">Record expense</h2><EntryForm options={options} /></section><EntryHistory rows={[row]} /></main></div></div>);
    await page.setContent(`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body>${html}</body></html>`);
    await page.screenshot({ path: `test-results/phase3-${name}.png`, fullPage: true });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth ? [] : [...document.querySelectorAll("body *")].filter(element => { const bounds = element.getBoundingClientRect(); return bounds.width > 0 && bounds.right > innerWidth + 1 && getComputedStyle(element).position !== "fixed"; }).map(element => ({ tag: element.tagName, class: element.className, right: element.getBoundingClientRect().right })).slice(0, 12));
    expect(overflow).toEqual([]);
    expect(await page.getByRole("button", { name: "Add wallet", exact: true }).isVisible()).toBe(true);
    expect(await page.getByLabel("Amount (PHP)").evaluate(element => element.getBoundingClientRect().height >= 44)).toBe(true);
    await page.screenshot({ path: `test-results/phase3-${name}.png`, fullPage: true }); await page.close();
  }, 30000);
  for (const [name, width] of [["mobile", 320], ["tablet", 768], ["desktop", 1440]] as const) it(`fits ${name} planning breakdowns and accessible purchase forms`, async () => {
    const page = await browser.newPage({ viewport: { width, height: 1100 } });
    const wallets = options.wallets;
    const html = renderToStaticMarkup(<div className="app-frame account-frame"><aside className="sidebar"><p>PISO planning fixture</p></aside><div className="app-main"><main className="dashboard-content"><div className="page-heading"><div><h1>Make My Money Last</h1><p>Isolated planning fixture, synthetic records</p></div></div><DailyGuide guide={{ asOf: "2026-10-17", status: "ACTIVE", eligibleCentavos: "200000", reservedCentavos: "60000", availableCentavos: "140000", dailyCentavos: "46666", remainingDays: 3, totalDays: 3, elapsedDays: 0, eligibleWalletIds: [wallets[0].id] }} /><section className="card settings-card"><h2>Create budget cycle</h2><CycleForm wallets={wallets} today="2026-10-17" suggestedEnd="2026-10-19" /></section><section className="card settings-card"><h2>Create reservation</h2><ReservationForm wallets={wallets} reservations={[]} /></section><PurchaseSimulator wallets={wallets} today="2026-10-17" /></main></div></div>);
    await page.setContent(`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body>${html}</body></html>`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.getByLabel("Item price (PHP)").evaluate(element => element.getBoundingClientRect().height >= 44)).toBe(true);
    expect(await page.getByRole("button", { name: "Check this purchase" }).isVisible()).toBe(true);
    expect(await page.getByRole("button", { name: "Create a savings goal" }).isEnabled()).toBe(true);
    await page.screenshot({ path: `test-results/phase4-${name}.png`, fullPage: true }); await page.close();
  }, 30000);
  for (const [name, width] of [["mobile", 320], ["tablet", 768], ["desktop", 1440]] as const) it(`fits ${name} category budgets, savings progress and allocation forms`, async () => {
    const page = await browser.newPage({ viewport: { width, height: 1100 } });
    const categories = options.categories;
    const budget = { id: "budget", userId: "fixture", categoryId: "food", name: "Food this month", frequency: "MONTHLY" as const, startDate: "2026-10-01", endDate: "2026-10-31", limitCentavos: "300000", thresholds: [50,75,90,100,101], notificationsEnabled: true, archivedAt: null, version: 0, categoryName: "Food & Drinks", spentCentavos: "280000", remainingCentavos: "20000", percent: 93.33, reached: [50,75,90], status: "NEAR_LIMIT", warnings: [] };
    const goal = { id: "goal", userId: "fixture", name: "Emergency fund", targetCentavos: "1000000", targetDate: "2027-01-18", cadence: "MONTHLY" as const, completedAt: null, archivedAt: null, version: 0, fundedCentavos: "250000", remainingCentavos: "750000", percent: 25, periods: 4, suggestedCentavos: "187500", nextMilestone: 50, status: "SAVING" };
    const html = renderToStaticMarkup(<div className="app-frame account-frame"><aside className="sidebar"><p>PISO Phase 5 fixture</p></aside><div className="app-main"><main className="dashboard-content"><div className="page-heading"><div><h1>Category budgets & savings</h1><p>Synthetic layout fixtures</p></div></div><div className="target-grid"><BudgetCard budget={budget} categories={categories} today="2026-10-18" /><GoalCard goal={goal} /></div><section className="card settings-card"><h2>Category budget</h2><CategoryBudgetForm categories={categories} today="2026-10-18" /></section><section className="card settings-card"><h2>Savings goal</h2><GoalForm /></section><section className="card settings-card"><h2>Goal allocation</h2><AllocationForm goal={goal} wallets={[{...options.wallets[0],availableCentavos:"200000"}]} /></section></main></div></div>);
    await page.setContent(`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body>${html}</body></html>`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.getByLabel("Target amount (PHP)").evaluate(element => element.getBoundingClientRect().height >= 44)).toBe(true);
    expect(await page.getByRole("button", { name: "Allocate to goal" }).isVisible()).toBe(true);
    await page.screenshot({ path: `test-results/phase5-${name}.png`, fullPage: true }); await page.close();
  }, 30000);
  for(const [name,width] of [["mobile",320],["tablet",768],["desktop",1440]] as const)it(`fits ${name} bill forms, notifications and analytics panels`,async()=>{
    const page=await browser.newPage({viewport:{width,height:1100}});
    const html=renderToStaticMarkup(<div className="app-frame account-frame"><aside className="sidebar">PISO Phase 6 fixture</aside><div className="app-main"><main className="dashboard-content"><h1>Bills and insights</h1><section className="card settings-card"><h2>Add bill</h2><BillForm options={{wallets:options.wallets,categories:options.categories,reservations:[]}} today="2026-10-18"/></section><div className="insight-totals">{["Income","Expenses","Net cash flow","Adjustments"].map(label=><section className="card" key={label}><p>{label}</p><strong className="bill-amount">PHP 100,000.00</strong></section>)}</div><div className="insight-chart-grid"><section className="card"><h2>Category distribution</h2><ul className="insight-legend"><li>Food & Drinks<strong>PHP 30,000.00</strong></li></ul></section><section className="card"><h2>Income versus expenses</h2><p>Accessible summary</p></section></div><section className="card settings-card"><h2>Notification preferences</h2><NoticePreferenceForm preferences={{billNotifications:true,budgetNotifications:true,milestoneNotifications:true}}/></section></main></div></div>);
    await page.setContent(`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body>${html}</body></html>`);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    expect(await page.getByLabel("Bill amount (PHP)").evaluate(element=>element.getBoundingClientRect().height>=44)).toBe(true);
    expect(await page.getByRole("button",{name:"Create bill"}).isVisible()).toBe(true);
    await page.screenshot({path:`test-results/phase6-${name}.png`,fullPage:true});await page.close();
  },30000);

});
