import Link from "next/link";
import { requireProfile } from "@/lib/auth/profile";
import { localToday } from "@/features/finance/domain";
import { savingsData } from "@/features/targets/read";
import { GoalCreateButton } from "@/features/targets/forms";
import { GoalCard } from "@/features/targets/cards";
import { Card } from "@/components/ui/card";
export const metadata = { title: "Savings goals" };
export default async function SavingsPage({ searchParams }: { searchParams: Promise<{ page?: string; archived?: string }> }) {
  const profile = await requireProfile(true), query = await searchParams;
  const today = localToday(new Date(), profile.preferences?.timezone), rawPage = Number(query.page ?? 1), page = Number.isSafeInteger(rawPage) && rawPage > 0 && rawPage <= 10000 ? rawPage : 1;
  const archived = query.archived === "1", data = await savingsData(profile.id, today, archived, page), pages = Math.max(1, Math.ceil(data.total / 20));
  return <><div className="page-heading finance-heading"><div><p className="eyebrow">SMALL STEPS. REAL PROGRESS.</p><h1>Your savings goals</h1><p className="muted">Protect existing money for what matters next.</p></div><GoalCreateButton /></div><nav className="target-tabs" aria-label="Savings views"><Link href="/app/savings" aria-current={!archived ? "page" : undefined}>Current & completed</Link><Link href="/app/savings?archived=1" aria-current={archived ? "page" : undefined}>Archived goals</Link><Link href="/app/budgets">Protected money →</Link></nav><p className="notice">Savings use reservations in existing wallets. Allocating or withdrawing protection never creates income, an expense, or a second wallet balance.</p><div className="target-grid">{data.goals.map(goal => <GoalCard key={goal.id} goal={goal} hideBalances={profile.preferences?.hideBalances} />)}</div>{!data.goals.length && <Card className="planning-empty"><h2>No goals in this view yet.</h2><p className="muted">An emergency fund, tuition, or your next laptop can start with a named target.</p></Card>}<nav className="finance-pagination" aria-label="Savings goal pages">{page > 1 && <Link href={`/app/savings?archived=${archived ? 1 : 0}&page=${page - 1}`} className="button button-secondary">Previous</Link>}<span>Page {page} of {pages}</span>{page < pages && <Link href={`/app/savings?archived=${archived ? 1 : 0}&page=${page + 1}`} className="button button-secondary">Next</Link>}</nav></>;
}
