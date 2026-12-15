"use client";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
export function ExportHistory({ query }: { query: string }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const lock = useRef(false);
  async function download() {
    if (lock.current) return; lock.current = true; setBusy(true); setError("");
    try {
      const response = await fetch(`/api/finance/export?${query}`, { cache: "no-store" });
      if (!response.ok) { const result = await response.json(); setError(result.error || "Export failed."); return; }
      const url = URL.createObjectURL(await response.blob()); const link = document.createElement("a");
      link.href = url; link.download = "piso-transactions.csv"; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setError("We couldn’t download this export. Check your connection and try again."); }
    finally { lock.current = false; setBusy(false); }
  }
  return <div><Button variant="secondary" onClick={download} disabled={busy}>{busy ? "Preparing CSV…" : "Export CSV"}</Button>{error && <p className="field-error" role="alert">{error}</p>}<p className="field-hint">All matching records, up to 5,000 per export.</p></div>;
}
