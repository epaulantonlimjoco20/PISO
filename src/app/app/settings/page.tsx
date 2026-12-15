import Link from "next/link";
import { requireProfile } from "@/lib/auth/profile";
import { Card } from "@/components/ui/card";
import { InstallPanel } from "@/components/pwa/install-panel";
import { ProfileForm } from "@/features/account/profile-form";

export const metadata = { title: "Profile and settings" };
export default async function SettingsPage() {
  const profile = await requireProfile(true);
  const preferences = profile.preferences;
  return <><div className="page-heading"><div><h1>Make it yours.</h1><p className="muted">Your profile and preferences, saved to your account.</p></div></div><Card className="settings-card"><h2 className="account-card-title">Profile and preferences</h2><ProfileForm initial={{ displayName: profile.displayName, timezone: preferences?.timezone ?? "Asia/Manila", theme: preferences?.theme ?? "LIGHT", currency: "PHP", language: "en", hideBalances: preferences?.hideBalances ?? false, notificationsEnabled: preferences?.billNotifications ?? true }} /></Card><Card className="settings-card"><h2 className="account-card-title">Your initial setup</h2><p className="muted">Revisit your income routine, financial priorities, and optional plans. Manage wallets on the Wallets page.</p><Link href="/onboarding?edit=1" className="text-link">Edit initial setup →</Link><p className="field-hint">The initial wallet is protected from setup edits. Use Wallets to rename, archive, or reconcile it; financial corrections are recorded in history.</p></Card><Card className="settings-card"><h2 className="account-card-title">Your data and account</h2><p className="muted">Download your complete account records or request account deletion.</p><Link href="/account/data" className="text-link">Account data and deletion</Link></Card><InstallPanel /></>;
}
