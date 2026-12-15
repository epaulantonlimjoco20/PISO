"use client";
import { ArrowDownLeft, Coffee, Bus, ShoppingBasket, BookOpen, Music2 } from "lucide-react";
import { usePreview } from "@/features/preview/context";
import type { DemoTransaction } from "@/features/preview/model";

export type PreviewTransaction=DemoTransaction;
const icons: Record<string,typeof Coffee>={"Food & Drinks":Coffee,Transportation:Bus,Groceries:ShoppingBasket,School:BookOpen,Entertainment:Music2,Allowance:ArrowDownLeft};
export function TransactionList({items,full=false}:{items:readonly PreviewTransaction[];full?:boolean}) {
  const {money}=usePreview();
  if(!items.length) return <div className="empty-state"><ShoppingBasket size={28}/><h3>No matching transactions</h3><p>Try a different search or clear your filters.</p></div>;
  return <div className={`transaction-table ${full?"transaction-table-full":""}`}><table><caption className="sr-only">Illustrative transactions, not personal financial records</caption><thead><tr><th scope="col">Transaction</th><th scope="col" className="table-category">Category</th><th scope="col" className="table-wallet">Wallet</th><th scope="col" className="table-date">Date</th><th scope="col" className="text-right">Amount</th></tr></thead><tbody>{items.map(t=>{const Icon=icons[t.category]??Coffee;return <tr key={t.id}><td><div className="transaction-name"><span className={`transaction-icon ${t.type==="income"?"transaction-income":""}`}><Icon size={17}/></span><div><strong>{t.name}</strong><small>{t.category} · {t.wallet}</small></div></div></td><td className="table-category"><span className="category-pill">{t.category}</span></td><td className="table-wallet">{t.wallet}</td><td className="table-date">Jun {Number(t.date.slice(-2))}</td><td className={`transaction-amount ${t.type==="income"?"income":""}`}><span className="sr-only">{t.type} </span>{t.type==="income"?"+":"−"}{money(t.amount)}</td></tr>;})}</tbody></table></div>;
}
