import Link from "next/link";
import { requireProfile } from "@/lib/auth/profile";
import { localToday } from "@/features/finance/domain";
import { planningData } from "@/features/planning/read";
import { PurchaseSimulator } from "@/features/planning/simulator";

export const metadata = { title: "Can I Afford This?" };
export default async function AffordabilityPage() {
  const profile = await requireProfile(true);
  const today = localToday(new Date(), profile.preferences?.timezone);
  const data = await planningData(profile.id, today);
  return <><div className="page-heading finance-heading"><div><p className="eyebrow">PAUSE. CHECK. DECIDE.</p><h1>Can I afford this?</h1><p className="muted">See what a purchase leaves for the rest of your plan.</p></div><Link className="text-link" href="/app/budgets">Your daily spending guide →</Link></div><PurchaseSimulator wallets={data.wallets} today={today} hideBalances={profile.preferences?.hideBalances} /></>;
}
