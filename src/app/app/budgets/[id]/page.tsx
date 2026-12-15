import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth/profile";
import { getDb } from "@/lib/db";
import { uuidPattern } from "@/features/finance/domain";
import { cycleView } from "@/features/planning/repository";
import { DailyGuide } from "@/features/planning/guide";

export default async function PreviousCyclePage({ params }: { params: Promise<{ id: string }> }) {
  const profile = await requireProfile(true), { id } = await params;
  if (!uuidPattern.test(id)) notFound();
  const row = await getDb().budgetCycle.findFirst({ where: { id, userId: profile.id, closedAt: { not: null } }, include: { wallets: true } });
  if (!row) notFound();
  const cycle = cycleView(row);
  return <><Link href="/app/budgets" className="text-link">← Back to planning</Link><div className="page-heading"><div><h1>{cycle.name}</h1><p className="muted">{cycle.startDate} to {cycle.endDate} · closed {cycle.closedAt?.slice(0, 10)}</p></div></div><DailyGuide guide={cycle.closingSnapshot ? { ...cycle.closingSnapshot, status: "CLOSED" } : null} name={cycle.name} hideBalances={profile.preferences?.hideBalances} /></>;
}
