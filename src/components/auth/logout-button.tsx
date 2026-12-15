"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function LogoutButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const router = useRouter();
  async function logout() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const response = await fetch("/auth/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (!response.ok) throw new Error();
      router.replace("/login");
      router.refresh();
    } catch { setError("Couldn’t log out. Try again."); }
    finally { lock.current = false; setBusy(false); }
  }
  return <div><Button variant="secondary" size="sm" onClick={logout} disabled={busy}>{busy ? "Logging out…" : "Log out"}</Button>{error && <p className="field-error" role="alert">{error}</p>}</div>;
}
