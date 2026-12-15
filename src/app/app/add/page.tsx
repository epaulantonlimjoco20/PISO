import { requireProfile } from "@/lib/auth/profile";
import { optionsFor } from "@/features/finance/read";
import { localToday } from "@/features/finance/domain";
import { EntryForm } from "@/features/finance/forms";
import { Card } from "@/components/ui/card";
export default async function AddTransactionPage() {
  const profile = await requireProfile(true);
  const options = await optionsFor(profile.id, localToday(new Date(), profile.preferences?.timezone), profile.preferences?.hideBalances);
  return <><div className="page-heading"><div><h1>Record your money.</h1><p className="muted">Income, expenses, and transfers, in one place.</p></div></div><Card className="settings-card"><EntryForm options={options} /></Card></>;
}
