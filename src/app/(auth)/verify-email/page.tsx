import { AuthScreen } from "@/components/auth/auth-screen";
export const metadata = { title: "Verify email" };
export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) { return <AuthScreen mode="resend" query={await searchParams} />; }
