"use client";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useOnline } from "@/components/pwa/pwa-provider";
export default function AccountError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const online = useOnline();
  return <section className="card account-empty" role="alert"><p className="eyebrow">A little pause</p><h1 className="account-page-title">We couldn’t load your records.</h1><p className="muted">{online ? "Try loading this page again. If a save was interrupted, check your history before making another entry." : "Reconnect to request current records. Financial changes are not queued offline."}</p><div className="finance-actions"><Button onClick={reset} disabled={!online}>Try again</Button><Link href="/app" className="button button-secondary">Back to dashboard</Link></div></section>;
}
