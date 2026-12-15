import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth/profile";
import { ownedEntry, optionsFor } from "@/features/finance/read";
import { localToday, uuidPattern } from "@/features/finance/domain";
import { Card } from "@/components/ui/card";
import { EntryForm, DeleteEntry } from "@/features/finance/forms";
import { formatPeso } from "@/lib/money";
import { getDb } from "@/lib/db";

export default async function TransactionPage({ params }: { params: Promise<{ id: string }> }) {
  const profile = await requireProfile(true); const { id } = await params;
  if (!uuidPattern.test(id)) notFound();
  const entry = await ownedEntry(profile.id, id); if (!entry) notFound();
  const options = await optionsFor(profile.id, localToday(new Date(), profile.preferences?.timezone), profile.preferences?.hideBalances);
  const billPayment=await getDb().billPayment.findFirst({where:{userId:profile.id,transactionId:id},select:{occurrenceId:true}});
  const audits = await getDb().financialAudit.findMany({ where: { userId: profile.id, entityId: id }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, action: true, createdAt: true } });
  const money = (value: string) => options.hideBalances ? "••••••" : formatPeso(BigInt(value));
  return <><Link className="text-link" href="/app/transactions">← All transactions</Link><div className="page-heading"><div><h1>{entry.type === "ADJUSTMENT" ? "Balance reconciliation" : "Transaction details"}</h1><p className="muted">{entry.occurredAt} · {entry.walletName}{entry.destinationWalletName ? ` → ${entry.destinationWalletName}` : ""}</p></div></div><Card className="settings-card">{entry.type === "ADJUSTMENT" ? <><p>Previously calculated: {money(entry.previousBalanceCentavos ?? "0")}</p><p>Target at reconciliation: {money(entry.targetBalanceCentavos ?? "0")}</p><p>Adjustment: {money(entry.amountCentavos)}</p><p>Reason: {entry.note || "No reason supplied"}</p><p className="notice">This is a permanent correction event, excluded from ordinary income and expenses. Use a new reconciliation to correct it. Later backdated entries can change the current balance; this event retains its originally recorded difference.</p></> : billPayment?<><p>This expense belongs to a bill payment. Corrections preserve the bill and payment history.</p><p className="money">{money(entry.amountCentavos)}</p><Link className="text-link" href={`/app/bills/occurrences/${billPayment.occurrenceId}`}>Review or reverse bill payment ?</Link></>: <><EntryForm options={options} entry={entry} /><div className="finance-danger-zone"><DeleteEntry entry={entry} /></div></>}</Card><Card className="settings-card"><h2 className="account-card-title">Change history</h2><p className="field-hint">Latest 20 audit events. Previous versions remain stored.</p>{audits.map(audit => <p key={audit.id}>{audit.action.replaceAll(".", " · ")} · {audit.createdAt.toISOString()}</p>)}</Card></>;
}
