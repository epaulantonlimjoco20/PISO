import { AuthScreen } from "@/components/auth/auth-screen";
export const metadata={title:"Log in"};
export default async function LoginPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){return <AuthScreen mode="login" query={await searchParams}/>;}
