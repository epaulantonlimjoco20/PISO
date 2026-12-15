"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useOnline } from "@/components/pwa/pwa-provider";

export function BalancePrivacy({ hidden }: { hidden: boolean }) {
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const lock = useRef(false);
  const router = useRouter();
  const online = useOnline();
  async function toggle() {
    if (lock.current || !navigator.onLine) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const response = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hideBalances: !hidden }) });
      if (!response.ok) throw new Error();
      startTransition(() => router.refresh());
    } catch { setError("Privacy could not be updated. Check your connection and try again."); }
    finally { lock.current = false; setBusy(false); }
  }
  return <div className="privacy-control"><Button variant="ghost" size="icon" onClick={toggle} disabled={busy || pending || !online} aria-label={hidden ? "Show monetary values" : "Hide monetary values"} aria-pressed={hidden} aria-busy={busy || pending}>{hidden ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}</Button>{error && <p role="alert" className="privacy-error form-error">{error}</p>}</div>;
}
