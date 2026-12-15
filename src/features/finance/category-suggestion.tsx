"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { useOnline } from "@/components/pwa/pwa-provider";
import type { CategorySuggestion } from "./category-suggestions";

export type SuggestionLookup = (merchant: string, signal: AbortSignal) => Promise<CategorySuggestion | null>;
const subscribeReady = () => () => {};
const clientReady = () => true;
const serverReady = () => false;
async function lookupCategory(merchant: string, signal: AbortSignal) {
  const response = await fetch("/api/finance/category-suggestion", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ merchant }), cache: "no-store", signal,
  });
  if (!response.ok) throw new Error("Suggestion unavailable.");
  const result: { suggestion: CategorySuggestion | null } = await response.json();
  return result.suggestion;
}

/** Parents key this by merchant/category, discarding requests after any manual edit. */
export function CategorySuggestionControl({ merchant, categories, onApply, lookup = lookupCategory }: {
  merchant: string; categories: ReadonlyArray<{ id: string; name: string }>; onApply: (id: string) => void; lookup?: SuggestionLookup;
}) {
  const online = useOnline();
  const ready = useSyncExternalStore(subscribeReady, clientReady, serverReady);
  const [busy, setBusy] = useState(false);
  const [suggestion, setSuggestion] = useState<CategorySuggestion | null>(null);
  const [message, setMessage] = useState("");
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    function offline() {
      generation.current++; controller.current?.abort();
      setBusy(false); setSuggestion(null); setMessage("Connect to request a category suggestion.");
    }
    window.addEventListener("offline", offline);
    return () => { controller.current?.abort(); window.removeEventListener("offline", offline); };
  }, []);
  async function requestSuggestion() {
    if (!navigator.onLine || !merchant.trim()) return;
    controller.current?.abort();
    const abort = new AbortController(); controller.current = abort;
    const request = ++generation.current;
    setBusy(true); setSuggestion(null); setMessage("Looking for matching past expenses…");
    try {
      const result = await lookup(merchant, abort.signal);
      if (request !== generation.current || abort.signal.aborted || !navigator.onLine) return;
      const category = result && categories.find(row => row.id === result.categoryId);
      setSuggestion(category && result ? { ...result, categoryName: category.name } : null);
      setMessage(category ? "Review the suggested category. Your selection has not changed." : "Not enough consistent matching history. Choose a category yourself.");
    } catch {
      if (request === generation.current && !abort.signal.aborted) setMessage("Suggestions are unavailable. You can still choose a category and record your expense.");
    } finally {
      if (request === generation.current && !abort.signal.aborted) setBusy(false);
    }
  }
  return <div className="category-suggestion">
    <p className="field-hint">Suggestions use your past expenses in PISO. Nothing is sent to an external AI service.</p>
    <Button type="button" variant="secondary" disabled={!ready || !online || busy || !merchant.trim()} onClick={requestSuggestion}>{busy ? "Looking…" : "Suggest category"}</Button>
    <div role="status" aria-live="polite" aria-atomic="true">
      {message && <p className="field-hint">{message}</p>}
      {suggestion && <div className="category-suggestion-result"><p><strong>{suggestion.categoryName}</strong><span className="field-hint">{suggestion.explanation}</span></p><Button type="button" variant="secondary" disabled={!online} onClick={() => { if (navigator.onLine) onApply(suggestion.categoryId); }}>Use suggestion</Button></div>}
    </div>
    {!online && <p className="field-hint">Connect to request a category suggestion. Nothing is queued.</p>}
  </div>;
}
