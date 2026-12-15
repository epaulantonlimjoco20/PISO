import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { MobileMenu } from "./mobile-menu";
import { ThemeToggle } from "./theme-toggle";
import { Logo } from "./logo";
import { Button } from "@/components/ui/button";

const links = [["Features", "/features"], ["How it works", "/how-it-works"], ["About", "/about"], ["FAQs", "/faq"]] as const;
export function MarketingShell({ children }: { children: React.ReactNode }) {
  return <>
    <header className="marketing-nav"><div className="container marketing-nav-inner"><Logo /><nav className="nav-links" aria-label="Main navigation">{links.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}</nav><div className="nav-actions"><ThemeToggle /><Button asChild variant="ghost"><Link href="/login">Log in</Link></Button><Button asChild><Link href="/register">Get started <ArrowUpRight size={15} aria-hidden="true" /></Link></Button><MobileMenu links={[...links, ["Product preview", "/preview"], ["Install PISO", "/install"], ["Log in", "/login"], ["Get started", "/register"]]} /></div></div></header>
    <main id="main">{children}</main>
    <footer className="footer"><div className="container"><div className="footer-main"><div className="footer-brand"><Logo /><p>Every peso has a purpose.<br />Made with everyday Filipinos in mind.</p><Link href="/install" className="text-link footer-install">Add PISO to your home screen →</Link></div><div className="footer-links"><div><strong>Explore</strong><Link href="/features">Features</Link><Link href="/how-it-works">How it works</Link><Link href="/preview">Product preview</Link></div><div><strong>PISO</strong><Link href="/about">About</Link><Link href="/faq">FAQs</Link><Link href="/contact">Contact & support</Link></div><div><strong>Legal drafts</strong><Link href="/privacy">Privacy policy</Link><Link href="/terms">Terms of service</Link></div></div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} PISO. Every peso has a purpose.</span><span>In development · Manual tracking · No bank connections</span></div></div></footer>
  </>;
}
