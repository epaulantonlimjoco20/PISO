"use client";

import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { RefreshCw, WifiOff } from "lucide-react";

export function subscribeConnection(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => { window.removeEventListener("online", callback); window.removeEventListener("offline", callback); };
}
export const connectionSnapshot = () => navigator.onLine;
export const serverConnectionSnapshot = () => true;
export function useOnline() { return useSyncExternalStore(subscribeConnection, connectionSnapshot, serverConnectionSnapshot); }

type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type PwaState = { prompt: InstallEvent | null; installed: boolean; workerError: boolean; installing: boolean; install(): Promise<void> };
const Context = createContext<PwaState>({ prompt: null, installed: false, workerError: false, installing: false, install: async () => {} });
export const usePwa = () => useContext(Context);

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const online = useOnline();
  const announcement = useRef<HTMLDivElement>(null);
  const [reconnected, setReconnected] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [workerError, setWorkerError] = useState(false);
  useEffect(() => {
    const element = announcement.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const update = () => document.documentElement.style.setProperty("--connection-height", `${element.getBoundingClientRect().height}px`);
    const observer = new ResizeObserver(update); observer.observe(element); update();
    return () => { observer.disconnect(); document.documentElement.style.removeProperty("--connection-height"); };
  }, []);
  useEffect(() => {
    const media = window.matchMedia("(display-mode: standalone)");
    const updateInstalled = () => setInstalled(media.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    queueMicrotask(updateInstalled);
    const capturePrompt = (event: Event) => { event.preventDefault(); setPrompt(event as InstallEvent); };
    const onInstalled = () => { setInstalled(true); setPrompt(null); };
    const onOffline = () => setReconnected(false);
    const onOnline = () => { setBlocked(false); setReconnected(true); };
    const guardSubmit = (event: Event) => {
      // Keep drafts in the open form; do not submit or queue them offline.
      if (!navigator.onLine && event.target instanceof HTMLFormElement && event.target.getAttribute("method")?.toLowerCase() !== "get") {
        event.preventDefault(); event.stopImmediatePropagation(); setBlocked(true);
      }
    };
    window.addEventListener("beforeinstallprompt", capturePrompt);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("submit", guardSubmit, true);
    media.addEventListener("change", updateInstalled);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator && window.isSecureContext) {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => setWorkerError(true));
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", capturePrompt);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("submit", guardSubmit, true);
      media.removeEventListener("change", updateInstalled);
    };
  }, []);
  async function install() {
    if (!prompt || installing) return;
    setInstalling(true);
    try { await prompt.prompt(); await prompt.userChoice; }
    catch { /* Browser declined the prompt; installation guidance remains available. */ }
    finally { setPrompt(null); setInstalling(false); }
  }
  return <Context value={{ prompt, installed, workerError, installing, install }}>
    <div ref={announcement} className="connection-announcement" role="status" aria-live="polite" aria-atomic="true">
      {!online ? <div className="connection-banner"><WifiOff size={18} aria-hidden="true" /><span>You’re offline. Displayed records may be out of date. Financial changes need a connection and won’t be queued.</span></div> : reconnected ? <div className="connection-banner connection-restored"><span>You’re back online. Refresh to load current records. Unsaved form entries will be cleared.</span><button type="button" onClick={() => window.location.reload()}><RefreshCw size={16} aria-hidden="true" />Refresh</button></div> : null}
    </div>
    {blocked && <p className="connection-blocked" role="alert">Connect to the internet before saving. Your form has not been submitted.</p>}
    {children}
  </Context>;
}
