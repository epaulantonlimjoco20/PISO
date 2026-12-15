import Link from "next/link";
import { CalendarDays, ShieldCheck, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { formatPeso } from "@/lib/money";
import type { Guide } from "./domain";

export function DailyGuide({ guide, name, todayExpenses = "0", cycleExpenses = "0", hideBalances = false, compact = false }: { guide: Guide | null; name?: string; todayExpenses?: string; cycleExpenses?: string; hideBalances?: boolean; compact?: boolean }) {
  const money = (value: string) => hideBalances ? "••••••" : formatPeso(BigInt(value));
  if (!guide) return <Card className="planning-empty"><CalendarDays size={28} /><h2 className="account-card-title">Make My Money Last</h2><p>Give your available money a daily plan. Select wallets and an end date to get started.</p><Link href="/app/budgets" className="text-link">Set up your daily guide →</Link></Card>;
  const messages: Record<Guide["status"], string> = {
    ACTIVE: BigInt(guide.availableCentavos) === 0n ? "Your eligible money is fully reserved. Release funding or record received income before spending." : "This guide spreads your current unreserved funds across the remaining days. Each expense reduces what is left to share.",
    UPCOMING: "Your cycle has not started. These are current funds, not a forecast; the daily guide begins on your start date.",
    EXPIRED: "Your cycle has ended. No daily amount is calculated with zero days left. Close or restart it to make a new plan.",
    CLOSED: "This saved breakdown shows the funds recorded when the cycle was closed. Later activity does not rewrite it.",
    NO_WALLETS: "No selected wallet is currently eligible. Restore a wallet, enable spending calculations, or edit this cycle.",
    SHORTFALL: "Your recorded funds fall short of protected money. Review balances and reduce reservations; a negative guide shows a shortfall, not permission to spend.",
  };
  return <Card className={`planning-guide ${compact ? "planning-guide-compact" : ""}`}><div className="planning-guide-title"><span className="wallet-symbol"><Sparkles size={22} /></span><div><p className="eyebrow">MAKE MY MONEY LAST</p><h2 className="account-card-title">{name ?? "Your daily spending guide"}</h2></div><span className="planning-status">{guide.status.toLowerCase().replaceAll("_", " ")}</span></div>
    <div className="planning-daily"><span>Suggested spending per day</span><strong className="money">{guide.dailyCentavos === null || guide.status === "CLOSED" ? "—" : money(guide.dailyCentavos)}</strong><span>{guide.remainingDays} {guide.remainingDays === 1 ? "day" : "days"} remaining · today and end date included</span></div>
    <p className={guide.status === "SHORTFALL" ? "form-error" : "notice"} role="status">{messages[guide.status]}</p>
    <dl className="planning-breakdown"><div><dt>Eligible tracked funds</dt><dd className="money">{money(guide.eligibleCentavos)}</dd></div><div><dt><ShieldCheck size={15} />Active funded reservations</dt><dd className="money">− {money(guide.reservedCentavos)}</dd></div><div className="planning-breakdown-total"><dt>Unreserved available funds</dt><dd className="money">{money(guide.availableCentavos)}</dd></div><div><dt>Divide across remaining days</dt><dd>{guide.remainingDays}</dd></div></dl>
    {!compact && guide.status !== "CLOSED" && <><div className="planning-progress"><label htmlFor="cycle-progress">Cycle progress · {guide.elapsedDays} of {guide.totalDays} days elapsed</label><progress id="cycle-progress" max={guide.totalDays} value={guide.elapsedDays} /></div><div className="planning-expense-stats"><p>Today’s recorded expenses<strong className="money">{money(todayExpenses)}</strong></p><p>Expenses during this cycle<strong className="money">{money(cycleExpenses)}</strong></p></div><p className="field-hint">Expenses shown use eligible wallets only. They are already reflected in tracked balances and are not subtracted again.</p></>}
    <p className="field-hint">As of {guide.asOf} in your account timezone. Amounts round down to a centavo, including negative shortfalls. Expected income and unfunded obligations are excluded. The guide is based on manually tracked records and cannot guarantee affordability.</p>
    {compact && <Link className="text-link" href="/app/budgets">View the full plan →</Link>}
  </Card>;
}
