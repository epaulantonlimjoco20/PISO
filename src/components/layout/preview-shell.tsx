"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, ArrowLeftRight, Wallet, ChartPie, Target, CalendarDays, ChartNoAxesCombined, Calculator, Settings2, ArrowUpRight, CircleHelp, Eye, EyeOff, Plus, MoreHorizontal, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "./theme-toggle";
import { Logo } from "./logo";
import { PreviewProvider, usePreview } from "@/features/preview/context";

const nav = [
  {label:"Dashboard",icon:LayoutDashboard,href:"/preview"},
  {label:"Transactions",icon:ArrowLeftRight,href:"/preview/transactions"},
  {label:"Category suggestions",icon:Target,href:"/preview/category-suggestions"},
  {label:"Wallets",icon:Wallet,href:"/preview/wallets"},
  {label:"Budgets",icon:ChartPie,href:"/preview/budgets"}, {label:"Savings goals",icon:Target,href:"/preview/savings"},
  {label:"Bills",icon:CalendarDays,href:"/preview/bills"}, {label:"Affordability",icon:Calculator,href:"/preview/affordability"},
  {label:"Insights",icon:ChartNoAxesCombined,href:"/preview/insights"},
  {label:"Preferences",icon:Settings2,href:"/preview/preferences"},
];
function Shell({children}:{children:React.ReactNode}) {
  const path=usePathname();
  const {hidden,toggle}=usePreview();
  return <div className="app-frame ynab-preview"><aside className="sidebar"><div className="sidebar-brand"><Logo light/><span className="sidebar-tag">EVERY PESO HAS A PURPOSE.</span></div><p className="sidebar-section">YOUR MONEY</p><nav aria-label="Preview navigation" className="sidebar-nav">{nav.map(item=><Link href={item.href} key={item.label} className={path===item.href?"active":""} aria-current={path===item.href?"page":undefined}><item.icon size={18}/><span>{item.label}</span></Link>)}</nav><div className="sidebar-bottom"><div className="sidebar-help"><span className="help-icon"><CircleHelp size={19}/></span><h3>A little help goes a long way.</h3><p>Find your way around PISO.</p><Link href="/faq">Visit the help center <ArrowUpRight size={14}/></Link></div><Link href="/" className="sidebar-home"><ArrowLeft size={16}/> Back to website</Link><div className="sidebar-profile"><span className="avatar">P</span><div><strong>Product preview</strong><p>Illustrative sample data</p></div><span className="status-dot" aria-hidden="true"/></div></div></aside><div className="app-main"><header className="app-topbar"><div className="topbar-left"><span className="mobile-logo"><Logo/></span><span className="topbar-location">Your personal space <span>/</span> <strong>{nav.find(n=>n.href===path)?.label??"Dashboard"}</strong></span></div><div className="topbar-actions"><ThemeToggle /><Link href="/" className="topbar-back">Visit website <ArrowUpRight size={13}/></Link><Button variant="ghost" size="icon" onClick={toggle} aria-label={hidden?"Show monetary values":"Hide monetary values"} aria-pressed={hidden}>{hidden?<EyeOff size={18}/>:<Eye size={18}/>}</Button><Button asChild variant="ghost" size="icon"><Link href="/faq" aria-label="Help and frequently asked questions"><CircleHelp size={18}/></Link></Button><span className="avatar avatar-light" aria-label="Preview mode">P</span></div></header><div className="preview-banner"><span><strong>Product preview</strong><span className="banner-detail"> · Sample data only. Demo changes reset when you reload.</span></span><Link href="/about">What’s coming <ArrowUpRight size={12}/></Link></div><main id="main" className="dashboard-content">{children}</main><footer className="app-footer"><span>piso. · Money made manageable.</span><span>Manually tracked. Never a verified bank balance.</span></footer></div><nav className="bottom-nav" aria-label="Mobile app navigation"><Link href="/preview" aria-current={path==="/preview"?"page":undefined}><LayoutDashboard size={20}/><span>Home</span></Link><Link href="/preview/transactions" aria-current={path==="/preview/transactions"?"page":undefined}><ArrowLeftRight size={20}/><span>Transactions</span></Link><button disabled title="Direct transaction entry requires an account" aria-label="Add transaction (account required)"><span className="add-circle"><Plus size={23}/></span><span>Add</span></button><Link href="/preview/budgets" aria-current={path==="/preview/budgets"?"page":undefined}><ChartPie size={20}/><span>Budgets</span></Link><details className="more-nav"><summary><MoreHorizontal size={20}/><span>More</span></summary><div className="more-panel"><p className="eyebrow">Explore the preview</p>{nav.filter(n=>n.href&&n.href!=="/preview").map(n=><Link href={n.href} onClick={event => event.currentTarget.closest("details")?.removeAttribute("open")} key={n.label}><n.icon size={18}/>{n.label}</Link>)}<Link href="/faq"><CircleHelp size={18}/>Help & roadmap</Link></div></details></nav></div>;
}
export function PreviewShell({children}:{children:React.ReactNode}) {return <PreviewProvider><Shell>{children}</Shell></PreviewProvider>;}
