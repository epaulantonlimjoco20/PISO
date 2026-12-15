"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "./theme-provider";

export function ThemeModeButton({ dark, onToggle }: { dark: boolean; onToggle: () => void }) {
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  return <button type="button" className="theme-toggle" onClick={onToggle} aria-label={label} title={label} aria-pressed={dark}>
    {dark ? <Sun size={21} strokeWidth={1.7} aria-hidden="true" /> : <Moon size={21} strokeWidth={1.7} aria-hidden="true" />}
  </button>;
}

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return <ThemeModeButton dark={resolvedTheme === "dark"} onToggle={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} />;
}
