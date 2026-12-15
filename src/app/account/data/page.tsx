import Link from "next/link";
import { requireProfile } from "@/lib/auth/profile";
import { AccountDataPanel } from "@/features/account/data-panel";
import { deletionRequestFor } from "@/features/account/deletion-repository";
import { Logo } from "@/components/layout/logo";
import { LogoutButton } from "@/components/auth/logout-button";
export const dynamic="force-dynamic";
export const metadata={title:"Account data and deletion",robots:{index:false,follow:false}};
export default async function AccountDataPage(){const profile=await requireProfile();const request=await deletionRequestFor(profile.id);return <main id="main" className="account-data-page container"><header className="account-data-header"><Logo/><Link href={profile.onboardedAt?"/app/settings":"/onboarding"} className="text-link">Back to your account</Link><LogoutButton/></header><div className="page-hero"><p className="eyebrow">YOUR RECORDS, YOUR CHOICE</p><h1>Account data and deletion</h1><p>Control your PISO records and understand what happens when you leave.</p></div><AccountDataPanel request={request}/><p className="field-hint">Read the <Link href="/privacy" className="text-link">privacy notice</Link> and <Link href="/contact" className="text-link">support information</Link> for operator and retention details.</p></main>;}
