import Link from "next/link";
import { requireProfile } from "@/lib/auth/profile";
import { walletViews } from "@/features/finance/read";
import { Card } from "@/components/ui/card";
import { formatPeso } from "@/lib/money";
import { walletTypes } from "@/features/finance/domain";
import { WalletCreateButton, FinanceIcon } from "@/features/finance/forms";

export const metadata = { title: "Your wallets" };
export default async function WalletsPage() {
  const profile = await requireProfile(true);
  const wallets = await walletViews(profile.id);
  const money = (value: bigint) => profile.preferences?.hideBalances ? "••••••" : formatPeso(value);
  const active = wallets.filter(wallet => !wallet.archivedAt);
  const archived = wallets.filter(wallet => wallet.archivedAt);
  return <><div className="page-heading finance-heading"><div><p className="eyebrow">WHERE YOUR MONEY LIVES</p><h1>Your wallets.</h1><p className="muted">Manually tracked cash, e-wallets, banks, and savings.</p></div><WalletCreateButton /></div><Card className="account-balance finance-wallet-total"><p>Total active tracked balance</p><strong className="money">{money(active.reduce((sum, wallet) => sum + BigInt(wallet.balanceCentavos), 0n))}</strong><p>{active.length} active wallets · opening balances plus recorded activity</p></Card><div className="finance-wallet-grid">{active.map(wallet => <Card key={wallet.id}><div className="wallet-symbol"><FinanceIcon name={wallet.icon} /></div><h2 className="account-card-title"><Link href={`/app/wallets/${wallet.id}`}>{wallet.name}</Link></h2><p className="muted">{walletTypes[wallet.type]}</p><p className="account-wallet-amount money">{money(BigInt(wallet.balanceCentavos))}</p><p className="field-hint">{wallet.includeInSpendable ? "Included in spending calculations" : "Excluded from spending calculations"}</p><Link href={`/app/wallets/${wallet.id}`} className="button button-secondary mt-4">Details & activity</Link></Card>)}</div>{!active.length && <Card className="account-empty"><h2>Bring your money into view.</h2><p>Create a wallet or restore one below to start recording activity.</p></Card>}{!!archived.length && <section className="finance-archived"><h2 className="account-card-title">Archived wallets</h2><p className="muted">Excluded from active balances; history stays in reports. Archived tracked total: {money(archived.reduce((sum, wallet) => sum + BigInt(wallet.balanceCentavos), 0n))}.</p><div className="finance-wallet-grid">{archived.map(wallet => <Card key={wallet.id}><h3>{wallet.name}</h3><p>{money(BigInt(wallet.balanceCentavos))}</p><Link className="button button-secondary mt-4" href={`/app/wallets/${wallet.id}`}>Details & restore</Link></Card>)}</div></section>}<p className="notice mt-6">PISO does not hold money, move real funds, or connect to these providers. Balances reflect the records you enter.</p></>;
}
