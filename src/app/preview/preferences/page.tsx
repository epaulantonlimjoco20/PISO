"use client";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { usePreview } from "@/features/preview/context";
import { DemoReset } from "@/features/preview/planning-pages";
export default function PreferencesPage() {

  const {hidden,toggle}=usePreview();
  return <><div className="page-heading"><div><p className="eyebrow">MAKE YOURSELF COMFORTABLE</p><h1>A little more you<span>.</span></h1><p className="muted">These preview preferences are saved only in this browser.</p></div></div><div className="preferences-layout"><Card><CardHeader title="Display & privacy"/><div className="preference-row"><div><h3>Appearance</h3><p>Switch between light and dark mode.</p></div><ThemeToggle /></div><div className="preference-row"><div><h3>Hide monetary values</h3><p>Hide sample amounts and the spending chart.</p></div><Button role="switch" aria-checked={hidden} aria-label="Hide monetary values" variant="secondary" onClick={toggle}>{hidden?"On":"Off"}</Button></div><div className="preference-row"><div><h3>Currency</h3><p>Philippine peso (PHP)</p></div><span className="badge">PHP</span></div><div className="preference-row"><div><h3>Language</h3><p>English · Filipino localization is planned.</p></div><span className="badge">English</span></div><div className="preference-row"><div><h3>Timezone</h3><p>Asia/Manila for the illustrative examples.</p></div></div></Card><Card><CardHeader title="About your preview"/><div className="preferences-info"><p>No account is active. The dashboard uses a fixed example day, June 15, 2026, to keep its records and calculations consistent.</p><p>Display preferences stay in this browser. Budget edits, savings allocations, and bill payments last while you explore the demo; reloading restores the original sample records.</p><p>Use an account to manage your own financial records. Reset below to start the demo again.</p><DemoReset /></div></Card></div></>;
}
