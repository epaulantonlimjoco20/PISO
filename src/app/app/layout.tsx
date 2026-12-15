import { requireProfile } from "@/lib/auth/profile";
import { AccountShell } from "@/components/layout/account-shell";
import {localToday} from "@/features/finance/domain";
import {refreshAccountNotifications} from "@/features/notifications/sync";
import {unreadNotices} from "@/features/notifications/read";
// Reuse the established Phase 1 application shell styles on private routes too.
import "../preview/preview.css";
export const dynamic = "force-dynamic";
export const metadata={title:"Your account",robots:{index:false,follow:false}};
export default async function AccountLayout({children}:{children:React.ReactNode}) {const profile=await requireProfile(true);await refreshAccountNotifications(profile.id,localToday(new Date(),profile.preferences?.timezone));const unreadCount=await unreadNotices(profile.id);return <AccountShell unreadCount={unreadCount} hideBalances={profile.preferences?.hideBalances??false} displayName={profile.displayName} theme={profile.preferences?.theme??"LIGHT"}>{children}</AccountShell>;}
