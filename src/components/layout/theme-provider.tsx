"use client";
import { createContext, useContext, useEffect, useSyncExternalStore } from "react";
import { isTheme, type Theme } from "@/lib/theme";

const Context = createContext<{ theme: Theme; resolvedTheme: "light" | "dark"; setTheme: (theme: Theme) => void }>({ theme: "light", resolvedTheme: "light", setTheme: () => {} });
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback); window.addEventListener("piso-theme-change", callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener("piso-theme-change", callback); };
}
function snapshot(): Theme {
  try { const saved = localStorage.getItem("piso-theme"); if (isTheme(saved)) return saved; } catch { /* Session preference still works without storage. */ }
  const preference = document.documentElement.dataset.preference;
  return isTheme(preference) ? preference : "light";
}
function subscribeSystem(callback: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
const systemSnapshot = () => window.matchMedia("(prefers-color-scheme: dark)").matches;
function setTheme(value: Theme) {
  if (!isTheme(value)) return;
  document.documentElement.dataset.preference = value;
  try { localStorage.setItem("piso-theme", value); } catch { /* Session-only preference. */ }
  window.dispatchEvent(new Event("piso-theme-change"));
}
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(subscribe, snapshot, () => "light" as Theme);
  const systemDark = useSyncExternalStore(subscribeSystem, systemSnapshot, () => false);
  const resolvedTheme = theme === "system" ? (systemDark ? "dark" : "light") : theme;
  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    document.querySelectorAll('meta[name="theme-color"]').forEach(meta => meta.setAttribute("content", resolvedTheme === "dark" ? "#10251c" : "#dcebd8"));
  }, [resolvedTheme]);
  return <Context value={{ theme, resolvedTheme, setTheme }}>{children}</Context>;
}
export const useTheme = () => useContext(Context);
