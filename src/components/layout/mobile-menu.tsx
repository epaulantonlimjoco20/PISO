"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { LogoutButton } from "@/components/auth/logout-button";
import { setupModalDialog } from "@/lib/dialog";

export function MobileMenu({ links, label = "Open navigation", account = false }: { links: ReadonlyArray<readonly [string, string]>; label?: string; account?: boolean }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useId();
  const path = usePathname();
  useEffect(() => {
    if (!open) return;
    const element = dialog.current, button = trigger.current;
    if (element) return setupModalDialog(element, button);
  }, [open]);
  return <><button ref={trigger} type="button" className={account ? "mobile-more-button" : "button button-ghost button-icon mobile-menu-button"} aria-label={label} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}><Menu size={22} aria-hidden="true" />{account && <span>More</span>}</button><dialog ref={dialog} className="navigation-drawer" aria-labelledby={heading} onCancel={() => setOpen(false)} onClose={() => setOpen(false)}><header><h2 id={heading}>{account ? "Your money space" : "Explore PISO"}</h2><button type="button" className="button button-ghost button-icon" aria-label="Close navigation" onClick={() => setOpen(false)}><X size={22} aria-hidden="true" /></button></header><nav aria-label={account ? "More account navigation" : "Mobile navigation"}>{links.map(([text, href]) => <Link href={href} prefetch={!account} key={href} aria-current={path === href ? "page" : undefined} onClick={() => setOpen(false)}>{text}</Link>)}</nav>{account && <div className="drawer-account-actions"><LogoutButton /></div>}<p className="field-hint">Every peso has a purpose.</p></dialog></>;
}
