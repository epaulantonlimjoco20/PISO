"use client";
import Link from "next/link";
import { Wallet, ArrowUpRight, Landmark, Smartphone, PiggyBank } from "lucide-react";
import { Card } from "@/components/ui/card";
import { usePreview } from "@/features/preview/context";
const icons:Record<string,typeof Wallet>={Cash:Wallet,"E-wallet":Smartphone,Bank:Landmark,Savings:PiggyBank};
export default function WalletsPage() {
  const {money,wallets:previewWallets}=usePreview();
  return <><div className="page-heading"><div><p className="eyebrow">YOUR MONEY, BROUGHT TOGETHER</p><h1>A place for every peso<span>.</span></h1><p className="muted">Illustrative manually tracked wallets. No bank connections.</p></div></div><div className="wallet-grid">{previewWallets.map(w=>{const Icon=icons[w.type];return <Card className="wallet-card" key={w.name}><div className="wallet-card-top"><span><Icon size={23}/></span><span className="badge">{w.spendable?"Eligible for spending":"Excluded from spending"}</span></div><h2>{w.name}</h2><p className="wallet-type">{w.type} · Sample wallet</p><strong className="wallet-balance money">{money(w.balance)}</strong><div className="wallet-footer"><span>Tracked balance</span><Link href={`/preview/transactions?wallet=${encodeURIComponent(w.name)}`}>View activity <ArrowUpRight size={14}/></Link></div></Card>;})}</div><p className="notice mt-6">Sample balances are derived from example opening amounts and the listed transactions. Sample bill payments update these balances during this demo session. Manage your own wallets in the account app. Provider names are examples without affiliation.</p></>;
}
