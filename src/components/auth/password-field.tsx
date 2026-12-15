"use client";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export function PasswordField({ name, label, autoComplete = "new-password", error, minLength = 12 }: { name: string; label: string; autoComplete?: string; error?: string; minLength?: number }) {
  const [visible, setVisible] = useState(false);
  return <div className="field"><label htmlFor={name}>{label}</label><div className="password-control"><input id={name} name={name} type={visible ? "text" : "password"} required minLength={minLength} maxLength={128} autoComplete={autoComplete} aria-invalid={!!error} aria-describedby={error ? `${name}-error` : undefined} /><button type="button" onClick={() => setVisible(value => !value)} aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`} aria-pressed={visible}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>{error && <span className="field-error" id={`${name}-error`}>{error}</span>}</div>;
}
