"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ThemeModeButton } from "@/components/layout/theme-toggle";
import { useTheme } from "@/components/layout/theme-provider";
import { useOnline } from "@/components/pwa/pwa-provider";
import { Button } from "@/components/ui/button";
import { validateProfile, supportedTimezones } from "./validation";

type Preferences = { displayName: string; timezone: string; theme: string; currency: string; language: string; hideBalances: boolean; notificationsEnabled: boolean };
export function ProfileForm({ initial }: { initial: Preferences }) {
  const [data, setData] = useState(initial);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const online = useOnline();
  const { resolvedTheme } = useTheme();
  const selectedDark = data.theme === "SYSTEM" ? resolvedTheme === "dark" : data.theme === "DARK";
  const lock = useRef(false);
  const router = useRouter();
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (lock.current) return;
    setError(""); setMessage(""); const errors = validateProfile(data); setFields(errors);
    if (Object.keys(errors).length) { setError("Please check your preferences."); return; }
    lock.current = true; setBusy(true);
    try {
      const response = await fetch("/api/profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...data, updateNotifications: false }) });
      const result = await response.json();
      if (!response.ok) { setFields(result.fields || {}); setError(result.error); }
      else { setMessage(result.message); router.refresh(); }
    } catch { setError("We couldn’t save your profile. Check your connection and try again."); }
    finally { lock.current = false; setBusy(false); }
  }
  return <form method="post" onSubmit={save} aria-busy={busy} noValidate className="profile-form">{error && <p className="form-error" role="alert">{error}</p>}{message && <p className="notice" role="status">{message}</p>}<fieldset disabled={busy} className="form-fields"><label className="field">Display name<input name="displayName" value={data.displayName} maxLength={80} autoComplete="nickname" onChange={event => setData({ ...data, displayName: event.target.value })} aria-invalid={!!fields.displayName} aria-describedby="profile-name-error" /><span className="field-error" id="profile-name-error">{fields.displayName}</span></label><div className="form-columns"><label className="field">Timezone<select value={data.timezone} onChange={event => setData({ ...data, timezone: event.target.value })}>{supportedTimezones.map(zone => <option key={zone}>{zone}</option>)}</select></label><div className="field"><span>Appearance</span><div className="profile-theme-control"><ThemeModeButton dark={selectedDark} onToggle={() => setData({ ...data, theme: selectedDark ? "LIGHT" : "DARK" })} /><span className="field-hint">{selectedDark ? "Dark" : "Light"} - Save preferences to apply</span></div></div></div><div className="form-columns"><label className="field">Currency<select value="PHP" disabled><option value="PHP">PHP — Philippine peso</option></select></label><label className="field">Language<select value="en" disabled><option value="en">English</option></select></label></div><label className="choice"><input type="checkbox" checked={data.hideBalances} onChange={event => setData({ ...data, hideBalances: event.target.checked })} />Hide balances in my account</label><p className="field-hint">Manage bill, budget, and savings updates independently in <Link className="text-link" href="/app/notifications">Notification preferences</Link>.</p><Button type="submit" disabled={busy || !online}>{busy ? "Saving…" : "Save preferences"}</Button></fieldset></form>;
}
