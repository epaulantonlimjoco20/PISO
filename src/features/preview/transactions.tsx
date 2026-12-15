"use client";
import { useState } from "react";
import { Search, RotateCcw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TransactionList } from "@/components/transactions/transaction-list";
import { usePreview } from "./context";

export function PreviewTransactions({initialWallet=""}:{initialWallet?:string}) {
  const {money,wallets:previewWallets,state:{transactions:previewTransactions}}=usePreview();
  const [search,setSearch]=useState("");
  const [wallet,setWallet]=useState(previewWallets.some(w=>w.name===initialWallet)?initialWallet:"");
  const [type,setType]=useState("");
  const [category,setCategory]=useState("");
  const [sort,setSort]=useState("newest");
  const categories=[...new Set(previewTransactions.map(t=>t.category))];
  const items=previewTransactions.filter(t=>(!wallet||t.wallet===wallet)&&(!type||t.type===type)&&(!category||t.category===category)&&`${t.name} ${t.note} ${t.category}`.toLowerCase().includes(search.toLowerCase().trim())).toSorted((a,b)=>{
    if(sort==="amount-high")return a.amount===b.amount?0:a.amount>b.amount?-1:1;
    if(sort==="amount-low")return a.amount===b.amount?0:a.amount<b.amount?-1:1;
    return sort==="oldest"?a.date.localeCompare(b.date):b.date.localeCompare(a.date);
  });
  const expense=items.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amount,0n);
  const income=items.filter(t=>t.type==="income").reduce((s,t)=>s+t.amount,0n);
  function clear(){setSearch("");setWallet("");setType("");setCategory("");setSort("newest");}
  return <><div className="page-heading"><div><p className="eyebrow">THE EVERYDAY, ALL IN ONE PLACE</p><h1>Your transactions<span>.</span></h1><p className="muted">Search, filter, and explore the sample records.</p></div></div><Card><div className="filter-toolbar"><label className="field"><span className="inline-flex gap-2 items-center"><Search size={13}/> Search transactions</span><input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search a name, note, or category"/></label><label className="field">Wallet<select value={wallet} onChange={e=>setWallet(e.target.value)}><option value="">All wallets</option>{previewWallets.map(w=><option key={w.name}>{w.name}</option>)}</select></label><label className="field">Type<select value={type} onChange={e=>setType(e.target.value)}><option value="">All types</option><option value="expense">Expense</option><option value="income">Income</option></select></label><label className="field">Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">All categories</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label><Button variant="secondary" onClick={clear}><RotateCcw size={13}/> Clear</Button></div><div className="filter-meta"><p role="status">{items.length} of {previewTransactions.length} sample records · Expenses {money(expense)} · Income {money(income)}</p><label className="field"><span className="sr-only">Sort transactions</span><select aria-label="Sort transactions" value={sort} onChange={e=>setSort(e.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="amount-high">Amount: high to low</option><option value="amount-low">Amount: low to high</option></select></label></div><TransactionList items={items} full/></Card><p className="notice mt-5">These are synthetic records. Confirming a sample bill payment adds its expense here for this demo session. Direct transaction entry and exports are available in the account app.</p></>;
}
