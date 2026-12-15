import { LegalContent } from "@/features/marketing/legal-content";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/card";
import { features, steps, faqs } from "@/features/marketing/content";

const titles: Record<string,string> = { features:"Thoughtful tools for everyday money.", "how-it-works":"A clearer picture, one step at a time.", about:"Built for the everyday peso.", faq:"A little more clarity.", privacy:"Privacy policy draft", terms:"Terms of service draft", contact:"Contact & support" };
export function generateStaticParams() { return Object.keys(titles).map(page=>({page})); }
export async function generateMetadata({ params }: {params:Promise<{page:string}>}):Promise<Metadata> {const {page}=await params;return {title:Object.hasOwn(titles,page)?titles[page]:"Page not found", description:Object.hasOwn(titles,page)?`${titles[page]} Learn about PISO, the personal finance platform built for everyday Filipinos.`:undefined, alternates:Object.hasOwn(titles,page)?{canonical:`/${page}`}:undefined};}

export default async function InfoPage({ params }: {params:Promise<{page:string}>}) {
  const {page}=await params;
  if (!Object.hasOwn(titles,page)) notFound();
  if(page==="privacy"||page==="terms"||page==="contact")return <div className="container"><header className="page-hero"><p className="eyebrow">PISO</p><h1>{titles[page]}</h1><p>How the application handles your account and records.</p></header><LegalContent page={page}/></div>;
  return <div className="container"><header className="page-hero"><p className="eyebrow">{page==="how-it-works"?"How it works":page}</p><h1>{titles[page]}</h1><p>{page==="features"?"Tools that bring your everyday money into focus: manually tracked wallets, spending, budgets, savings, bills, and insights.":page==="how-it-works"?"From scattered balances to a more manageable everyday budget.":"Every peso has a purpose. Here’s how we’re bringing that idea to life."}</p></header>
    {page==="features"?<><div className="feature-grid mb-12">{features.map(f=><Card key={f.title} className="feature-card"><div className="feature-icon"><f.icon size={22}/></div><h3>{f.title}</h3><p>{f.description}</p><span className="feature-status">Account tool</span></Card>)}</div><p className="notice mb-16">Try before signing up: <Link href="/preview" className="text-link">responsive dashboard preview</Link>, sample transaction filters, and local theme preferences.</p></>:null}
    {page==="how-it-works"?<><div className="steps mb-12">{steps.map((s,i)=><Card className="step" key={s.title}><span className="step-number">0{i+1}</span><h3>{s.title}</h3><p>{s.description}</p></Card>)}</div><p className="notice mb-16">Account setup and financial tools are available in configured environments; live-service verification remains pending. <Link href="/preview" className="text-link">Explore the current preview.</Link></p></>:null}
    {page==="faq"?<div className="faq-list prose-page">{faqs.map(f=><details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}</div>:null}
    {page==="about"?<article className="prose-page"><section><h2>Money made manageable.</h2><p>PISO is a personal finance platform in development for Filipinos managing allowances, salaries, freelance income, and everyday expenses. It starts with a simple idea: a clear picture of your money can make everyday decisions easier.</p></section><section><h2>Designed around real life</h2><p>Cash, an e-wallet, a bank account, money set aside for rent. Keeping track of it all shouldn’t require a complicated spreadsheet. PISO’s tools connect manually tracked wallets, transactions, budgets, savings, and bills in one shared account across your devices.</p></section><section><h2>Clarity before cleverness</h2><p>Financial accuracy, accessible interfaces, and privacy guide the implementation. We won’t imply a tracked balance is verified by a bank, count expected income as cash, or hide a shortfall behind a reassuring chart.</p></section><section><h2>Where we are today</h2><p>PISO includes account setup, wallets, transactions, budgets, savings goals, bills, insights, and in-app notifications in source, alongside the public website and labeled preview. Live authentication, email delivery, and database workflows still need environment configuration and acceptance testing. There are no customer numbers, testimonials, or external security certifications to claim.</p></section></article>:null}

  </div>;
}
