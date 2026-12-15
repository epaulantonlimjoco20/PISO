import { AuthScreen } from "@/components/auth/auth-screen";
export const metadata={title:"Reset password"};
export default async function ResetPasswordPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){return <AuthScreen mode="reset" query={await searchParams}/>;}
