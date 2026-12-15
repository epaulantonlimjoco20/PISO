import { PreviewTransactions } from "@/features/preview/transactions";
export default async function TransactionsPage({searchParams}:{searchParams:Promise<{wallet?:string}>}) {const {wallet}=await searchParams;return <PreviewTransactions initialWallet={wallet}/>;}
