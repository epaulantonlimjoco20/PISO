import Link from "next/link";
import { Wallet, CalendarDays } from "lucide-react";
import { requireProfile } from "@/lib/auth/profile";
import { formatPeso } from "@/lib/money";
import { Card, CardHeader } from "@/components/ui/card";
import { frequencies } from "@/features/onboarding/domain";
import { localToday } from "@/features/finance/domain";
import { dashboardData } from "@/features/finance/read";
import { EntryHistory } from "@/features/finance/history-ui";
import { QuickEntry, FinanceIcon } from "@/features/finance/forms";
import { DailyGuide } from "@/features/planning/guide";
import { TargetDashboard } from "@/features/targets/cards";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ verified?: string }> }) {
  const profile = await requireProfile(true); const today = localToday(new Date(), profile.preferences?.timezone); const start = `${today.slice(0, 7)}-01`;
  const { options, recent, totals, income, planning, targets } = await dashboardData(profile.id, today, profile.preferences?.hideBalances);
  const money = (value: bigint) => options.hideBalances ? "••••••" : formatPeso(value);
  const wallets = options.wallets.filter(wallet => !wallet.archivedAt);
  return <>{(await searchParams).verified === "success" && <p className="notice" role="status">Email confirmed. Welcome to your money space.</p>}<div className="page-heading finance-heading"><div><p className="eyebrow">A LITTLE MORE CLARITY</p><h1>Welcome, {profile.displayName}.</h1><p className="muted">Your records, your money, one clear picture.</p></div><div className="finance-actions"><QuickEntry options={options} /><QuickEntry options={options} type="INCOME" /><QuickEntry options={options} type="TRANSFER" /></div></div><TargetDashboard data={targets} hideBalances={options.hideBalances} />
    <div className="summary-grid"><Card className="account-balance"><Wallet size={22} /><p>Active tracked balance</p><strong className="money">{money(wallets.reduce((sum, wallet) => sum + BigInt(wallet.balanceCentavos), 0n))}</strong><p>{wallets.length} active wallets</p></Card>{[{ label: "Income this month", amount: totals.income }, { label: "Expenses this month", amount: totals.expenses }, { label: "Net cash flow", amount: totals.net }].map(item => <Card className="summary-card" key={item.label}><p className="muted">{item.label}</p><strong className="money">{money(item.amount)}</strong><p>{start} to {today}</p></Card>)}</div><p className="field-hint mb-6">Monthly cash flow includes all recorded wallets, including archived ones. Opening balances, transfers and corrections are excluded from income and expenses.</p>
    <div className="account-content-grid"><Card><CardHeader title="Where your money lives" action={<Link className="text-link" href="/app/wallets">Manage wallets →</Link>} />{wallets.map(wallet => <Link className="account-wallet-row" href={`/app/wallets/${wallet.id}`} key={wallet.id}><span className="wallet-symbol"><FinanceIcon name={wallet.icon} /></span><span><strong>{wallet.name}</strong><small>{wallet.includeInSpendable ? "Included in spending calculations" : "Excluded from spending calculations"}</small></span><strong className="money">{money(BigInt(wallet.balanceCentavos))}</strong></Link>)}{!wallets.length && <p className="notice">Create or restore a wallet to start tracking.</p>}</Card><Card><CalendarDays size={23} /><h2 className="account-card-title">Your income routine</h2><p>{income ? frequencies[income.frequency] : "Set manually"}</p><p className="muted">Next expected: {income?.nextExpectedDate?.toISOString().slice(0, 10) ?? "Not set yet"}</p>{income?.expectedAmountCentavos !== null && income?.expectedAmountCentavos !== undefined && <p>Expected: {money(income.expectedAmountCentavos)}</p>}<p className="field-hint">Expected income is not credited until you record it.</p><Link className="text-link" href="/onboarding?edit=1">Edit your routine →</Link></Card></div>
    <div className="planning-dashboard"><DailyGuide guide={planning.guide} name={planning.cycle?.name} hideBalances={options.hideBalances} compact /><Card><h2 className="account-card-title">A little clarity before you buy.</h2><p className="muted">Check a purchase against your wallet, protected funds, and daily plan.</p><Link href="/app/affordability" className="text-link">Can I afford this? →</Link></Card></div><Card><CardHeader title="Recent transactions" action={<Link href="/app/transactions" className="text-link">View all →</Link>} /><EntryHistory rows={recent} hideBalances={options.hideBalances} /></Card></>;
}
