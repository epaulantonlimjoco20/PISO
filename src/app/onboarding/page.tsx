import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth/profile";
import { getDb } from "@/lib/db";
import { emptySetup, type SetupData } from "@/features/onboarding/domain";
import { OnboardingWizard } from "@/features/onboarding/wizard";
import { formatCentavos } from "@/lib/money";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your money space", robots: { index: false, follow: false } };
export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ edit?: string; verified?: string }> }) {
  const profile = await requireProfile();
  const query = await searchParams;
  const edit = query.edit === "1";
  if (profile.onboardedAt && !edit) redirect("/app");
  const draft = await getDb().onboardingDraft.findUnique({ where: { userId: profile.id } });
  const initialWallet = await getDb().wallet.findUnique({ where: { userId_setupKey: { userId: profile.id, setupKey: "initial" } } });
  const payload = draft ? draft.payload as unknown as SetupData : emptySetup;
  const saved = initialWallet ? { ...payload, walletName: initialWallet.name, walletType: initialWallet.type, openingBalance: formatCentavos(initialWallet.openingBalanceCentavos) } : payload;
  return <OnboardingWizard displayName={profile.displayName} walletLocked={!!initialWallet} timezone={profile.preferences?.timezone ?? "Asia/Manila"} verified={query.verified === "success"} editing={edit} initial={{ payload: saved, step: edit && draft?.completed ? 0 : draft?.step ?? 0, version: draft?.version ?? 0, completed: false }} />;
}
