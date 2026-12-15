"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { LayoutDashboard, Wallet, Settings2, ArrowLeftRight, ChartPie, Target, CalendarDays, Calculator, ChartNoAxesCombined, Plus, Tags, Bell } from "lucide-react";
import { Logo } from "./logo";
import { useTheme } from "./theme-provider";
import { LogoutButton } from "@/components/auth/logout-button";
import { MobileMenu } from "./mobile-menu";
import { BalancePrivacy } from "./balance-privacy";

const navigation = [
  { href: "/app", label: "Dashboard", icon: LayoutDashboard },
  { href: "/app/wallets", label: "Wallets", icon: Wallet },
  { href: "/app/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/app/budgets", label: "Daily guide", icon: CalendarDays },
  { href: "/app/budgets/categories", label: "Category budgets", icon: ChartPie },
  { href: "/app/savings", label: "Savings", icon: Target },
  { href: "/app/bills", label: "Bills", icon: CalendarDays },
  { href: "/app/affordability", label: "Affordability", icon: Calculator },
  { href: "/app/insights", label: "Insights", icon: ChartNoAxesCombined },
  { href: "/app/categories", label: "Categories", icon: Tags },
  { href: "/app/notifications", label: "Notifications", icon: Bell },
  { href: "/app/settings", label: "Settings", icon: Settings2 },
];
export function AccountShell({ displayName, theme, children, unreadCount=0, hideBalances=false }: { displayName: string; theme: "LIGHT" | "DARK" | "SYSTEM"; children: React.ReactNode; unreadCount?: number; hideBalances?: boolean }) {
  const path = usePathname();
  const { setTheme } = useTheme();
  useEffect(() => { setTheme(theme.toLowerCase() as "light" | "dark" | "system"); }, [theme, setTheme]);
  const active = navigation.filter(item => item.href === path || (item.href !== "/app" && path.startsWith(`${item.href}/`))).sort((a,b) => b.href.length - a.href.length)[0];
  const primary = [navigation[0], navigation[2], { href: "/app/add", label: "Add", icon: Plus }, navigation[1]];
  return <div className="app-frame account-frame"><aside className="sidebar"><div className="sidebar-brand"><Logo light /><span className="sidebar-tag">EVERY PESO HAS A PURPOSE.</span></div><p className="sidebar-section">YOUR MONEY</p><nav className="sidebar-nav" aria-label="Account navigation">{navigation.map(item => <Link key={item.href} href={item.href} prefetch={false} aria-current={active?.href === item.href ? "page" : undefined} className={active?.href === item.href ? "active" : ""}><item.icon size={18} aria-hidden="true" /><span>{item.label}</span></Link>)}</nav><div className="sidebar-bottom"><p className="sidebar-account-name">{displayName}</p><Link href="/install" className="sidebar-home">Install PISO →</Link><LogoutButton /></div></aside><div className="app-main"><header className="app-topbar"><span className="mobile-logo"><Logo /></span><p className="topbar-location">Your money space <span>/</span> <strong>{active?.label ?? "Quick Add"}</strong></p><div className="topbar-actions"><BalancePrivacy hidden={hideBalances} /><Link className="notification-link" href="/app/notifications" aria-label={`Notifications, ${unreadCount} unread`}><Bell size={20} aria-hidden="true" /><span>{unreadCount>99?"99+":unreadCount}</span></Link><div className="topbar-logout"><LogoutButton /></div></div></header><main id="main" tabIndex={-1} className="dashboard-content">{children}</main><footer className="app-footer"><span>Manually tracked. Never a verified bank balance.</span><Link href="/install" className="text-link">Install PISO</Link></footer></div><nav className="bottom-nav" aria-label="Mobile account navigation">{primary.map(item => <Link key={item.href} href={item.href} prefetch={false} className={item.href === "/app/add" ? "quick-add-link" : undefined} aria-label={item.href === "/app/add" ? "Quick Add transaction" : undefined} aria-current={active?.href === item.href || path === item.href ? "page" : undefined}>{item.href === "/app/add" ? <span className="add-circle"><Plus size={23} aria-hidden="true" /></span> : <item.icon size={20} aria-hidden="true" />}<span>{item.href === "/app" ? "Home" : item.label}</span></Link>)}<MobileMenu account label="More account pages" links={[...navigation.map(item => [item.label, item.href] as const), ["Account data and deletion", "/account/data"], ["Install PISO", "/install"]]} /></nav></div>;
}
