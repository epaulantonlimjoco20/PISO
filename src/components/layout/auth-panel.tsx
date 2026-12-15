import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";

export function AuthPanel({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return <main id="main" className="auth-layout"><aside className="auth-brand"><Logo light /><div><p className="eyebrow mb-5" style={{ color: "#c5f277" }}>MONEY MADE MANAGEABLE</p><h2>A little clarity.<br />A lot more <span>possibility.</span></h2><p>Your everyday finances deserve a little breathing room. Start with your wallets, then find your own rhythm.</p><div className="auth-promise"><ShieldCheck size={22} /><span>Your own space.<br />Every peso, accounted for.</span></div></div><p>Every peso has a purpose.</p></aside><div className="auth-form-side"><div className="auth-form"><div className="auth-top-links"><Link href="/" className="text-link inline-flex gap-2 items-center"><ArrowLeft size={14} /> Back to PISO</Link><ThemeToggle /></div><h1>{title}</h1><p className="muted text-sm">{description}</p>{children}<p className="auth-bottom"><Link href="/privacy" className="text-link">Privacy</Link> · <Link href="/terms" className="text-link">Terms</Link> · <Link href="/preview" className="text-link">Explore the preview</Link></p></div></div></main>;
}
