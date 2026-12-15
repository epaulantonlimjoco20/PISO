import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth/profile";
import { getDb } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { formatPeso } from "@/lib/money";
import { walletTypes, uuidPattern, localToday } from "@/features/finance/domain";
import { optionsFor, history } from "@/features/finance/read";
import { historyFilters } from "@/features/finance/filters";
import { WalletArchive, WalletEditButton, ReconcileButton, QuickEntry, FinanceIcon } from "@/features/finance/forms";
import { EntryHistory } from "@/features/finance/history-ui";

export default async function WalletPage({ params }: { params: Promise<{ id: string }> }) {
  const profile = await requireProfile(true); const { id } = await params;
  if (!uuidPattern.test(id)) notFound();
  const owned = await getDb().wallet.findFirst({ where: { id, userId: profile.id } });
  if (!owned) notFound();
  const [options, activity] = await Promise.all([optionsFor(profile.id, localToday(new Date(), profile.preferences?.timezone), profile.preferences?.hideBalances), history(profile.id, historyFilters({ wallet: id }))]);
  const wallet = options.wallets.find(row => row.id === id); if (!wallet) notFound();
  return <><Link className="text-link" href="/app/wallets">← Your wallets</Link><div className="page-heading finance-heading"><div><h1>{wallet.name}</h1><p className="muted">{walletTypes[wallet.type]} · manually tracked{wallet.archivedAt ? " · Archived" : ""}</p></div><WalletArchive wallet={wallet} /></div><Card className="account-balance"><FinanceIcon name={wallet.icon} /><p>Calculated tracked balance</p><strong className="money">{options.hideBalances ? "••••••" : formatPeso(BigInt(wallet.balanceCentavos))}</strong><p>Opening balance plus recorded income, expenses, transfers and corrections.</p></Card><div className="finance-actions finance-section">{!wallet.archivedAt && <><WalletEditButton wallet={wallet} hideBalances={options.hideBalances} /><ReconcileButton wallet={wallet} hideBalances={options.hideBalances} /><QuickEntry options={options} /><QuickEntry options={options} type="INCOME" /><QuickEntry options={options} type="TRANSFER" /></>}</div>{wallet.archivedAt && <p className="notice">Restore this wallet before recording, editing, removing or reconciling its activity. Historical records remain available below.</p>}<h2 className="account-card-title">Recent activity & adjustments</h2><EntryHistory rows={activity.rows} hideBalances={options.hideBalances} /><p className="mt-5"><Link className="text-link" href={`/app/transactions?wallet=${wallet.id}`}>View full wallet history →</Link></p></>;
}
