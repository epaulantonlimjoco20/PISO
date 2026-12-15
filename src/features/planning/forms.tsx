"use client";
import { useId, useState } from "react";
import Link from "next/link";
import { FinanceDialog, MutationForm } from "@/features/finance/forms";
import { formatCentavos, formatPeso } from "@/lib/money";
import { reservedFor, type CycleView, type PlanningWallet, type ReservationView } from "./domain";

function PlanningField({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return <label className="field"><span className="field-label">{label}</span>{children}{error && <span className="field-error">{error}</span>}</label>;
}
export function CycleForm({ wallets, today, suggestedEnd, cycle, restart = false, onSuccess }: { wallets: PlanningWallet[]; today: string; suggestedEnd: string | null; cycle?: CycleView; restart?: boolean; onSuccess?: () => void }) {
  const eligible = wallets.filter(wallet => !wallet.archivedAt && wallet.includeInSpendable);
  const endId = useId();
  if (!eligible.length) return <p className="notice">Create or enable a wallet for spending calculations on the Wallets page first.</p>;
  const editing = !!cycle && !restart;
  return <MutationForm endpoint="/api/planning" action={restart ? "cycle.restart" : cycle ? "cycle.update" : "cycle.create"} initial={cycle ? { id: cycle.id, version: cycle.version } : {}} submitLabel={restart ? "Restart cycle" : cycle ? "Save cycle" : "Start budget cycle"} onSuccess={onSuccess} confirm={restart}>{fields => <>
    <PlanningField label="Cycle name" error={fields.name}><input name="name" defaultValue={editing ? cycle.name : "My spending plan"} maxLength={80} required /></PlanningField>
    <div className="form-columns"><PlanningField label="Start date" error={fields.startDate}><input name="startDate" type="date" defaultValue={editing ? cycle.startDate : today} required /></PlanningField><PlanningField label="End date (included)" error={fields.endDate}><input id={endId} name="endDate" type="date" defaultValue={editing ? cycle.endDate : suggestedEnd ?? today} min={today} required /></PlanningField></div>
    {suggestedEnd ? <p className="field-hint">Your next expected income date is {suggestedEnd}. It is suggested as an endpoint; its money is not included.</p> : <p className="field-hint">No upcoming income date is saved. Choose your own end date.</p>}
    <fieldset className="planning-wallet-choices"><legend className="field-label">Wallets contributing to this cycle</legend>{eligible.map(wallet => <label className="choice" key={wallet.id}><input type="checkbox" name="walletIds" value={wallet.id} defaultChecked={editing ? cycle.walletIds.includes(wallet.id) : true} />{wallet.name}</label>)}{fields.walletIds && <p className="field-error" role="alert">{fields.walletIds}</p>}</fieldset>
    <p className="field-hint">Today and the end date count. Up to 366 calendar days. Each remaining centavo is rounded down when divided across days. Archived or spending-excluded wallets stop contributing.</p>
    {restart && <p className="notice">The existing cycle will close with a saved breakdown. Reservations stay active and will not be copied or funded twice.</p>}
  </>}</MutationForm>;
}
export function CycleActions({ wallets, today, suggestedEnd, cycle }: { wallets: PlanningWallet[]; today: string; suggestedEnd: string | null; cycle: CycleView | null }) {
  const props = { wallets, today, suggestedEnd };
  if (!cycle) return <FinanceDialog title="Make My Money Last" trigger="Create budget cycle">{close => <CycleForm {...props} onSuccess={close} />}</FinanceDialog>;
  return <div className="finance-actions"><FinanceDialog title="Edit budget cycle" trigger="Edit cycle" secondary>{close => <CycleForm {...props} cycle={cycle} onSuccess={close} />}</FinanceDialog><FinanceDialog title="Restart budget cycle" trigger="Restart cycle" secondary>{close => <CycleForm {...props} cycle={cycle} restart onSuccess={close} />}</FinanceDialog><FinanceDialog title="Close budget cycle" trigger="Close cycle" secondary>{close => <MutationForm endpoint="/api/planning" action="cycle.close" initial={{ id: cycle.id, version: cycle.version }} onSuccess={close} submitLabel="Close cycle" confirm>{() => <p>Save the current calculation to your cycle history. Reservations remain active until you release them.</p>}</MutationForm>}</FinanceDialog></div>;
}
export function ReservationForm({ wallets, reservations, reservation, hideBalances = false, onSuccess }: { wallets: PlanningWallet[]; reservations: ReservationView[]; reservation?: ReservationView; hideBalances?: boolean; onSuccess?: () => void }) {
  const active = wallets.filter(wallet => !wallet.archivedAt);
  const [walletId, setWalletId] = useState(reservation?.walletId ?? active[0]?.id ?? "");
  const wallet = active.find(row => row.id === walletId);
  const free = wallet ? BigInt(wallet.balanceCentavos) - reservedFor(wallet.id, reservations.filter(row => row.id !== reservation?.id)) : 0n;
  if (!active.length) return <p className="notice">Create or restore a wallet before reserving money.</p>;
  return <MutationForm endpoint="/api/planning" action={reservation ? "reservation.update" : "reservation.create"} initial={reservation ? { id: reservation.id, version: reservation.version } : {}} onSuccess={onSuccess} submitLabel={reservation ? "Save reservation" : "Create reservation"}>{fields => <>
    <PlanningField label="Reservation name" error={fields.name}><input name="name" defaultValue={reservation?.name} maxLength={80} placeholder="Rent, tuition, emergency savings…" required /></PlanningField>
    <PlanningField label="Funding wallet" error={fields.walletId}><select name="walletId" value={walletId} onChange={event => setWalletId(event.target.value)} required>{active.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></PlanningField>
    <p className="notice">Available for this reservation: <strong className="money">{hideBalances ? "••••••" : formatPeso(free)}</strong>. Your existing funding is included when editing.</p>
    <div className="form-columns"><PlanningField label="Planned amount (PHP)" error={fields.amount}><input name="amount" inputMode="decimal" defaultValue={reservation ? formatCentavos(BigInt(reservation.amountCentavos)) : ""} placeholder="0.00" required /></PlanningField><PlanningField label="Funded amount (PHP)" error={fields.fundedAmount}><input name="fundedAmount" inputMode="decimal" defaultValue={reservation ? formatCentavos(BigInt(reservation.fundedCentavos)) : "0.00"} required /></PlanningField></div>
    <p className="field-hint">Only the funded portion is protected and deducted from your daily guide. Enter zero to keep an unfunded obligation. Funding cannot exceed this wallet’s unreserved balance.</p>
    <PlanningField label="Due date (optional)" error={fields.dueDate}><input name="dueDate" type="date" defaultValue={reservation?.dueDate ?? ""} /></PlanningField>
    <PlanningField label="Reservation note (optional)" error={fields.note}><textarea name="note" defaultValue={reservation?.note} maxLength={500} /></PlanningField>
    <p className="field-hint">Reservations do not move money or pay a bill. Release or reduce funding before recording the actual payment. Create goal allocations from Savings; bill linking is not available yet.</p>
  </>}</MutationForm>;
}
export function ReservationActions({ wallets, reservations, reservation, hideBalances }: { wallets: PlanningWallet[]; reservations: ReservationView[]; reservation?: ReservationView; hideBalances: boolean }) {
  if (reservation?.goalId) return <Link className="text-link" href={`/app/savings/${reservation.goalId}`}>Manage savings allocation →</Link>;
  if (!reservation) return <FinanceDialog title="Protect money for later" trigger="Add reservation">{close => <ReservationForm wallets={wallets} reservations={reservations} hideBalances={hideBalances} onSuccess={close} />}</FinanceDialog>;
  return <div className="finance-actions"><FinanceDialog title="Edit reservation" trigger="Edit reservation" secondary>{close => <ReservationForm wallets={wallets} reservations={reservations} reservation={reservation} hideBalances={hideBalances} onSuccess={close} />}</FinanceDialog><FinanceDialog title="Release reservation" trigger="Release reservation" secondary>{close => <MutationForm endpoint="/api/planning" action="reservation.release" initial={{ id: reservation.id, version: reservation.version }} submitLabel="Release reservation" onSuccess={close} confirm>{() => <p>Release funding for {reservation.name}. This makes the funds available to spend; it does not pay the obligation or change the wallet balance.</p>}</MutationForm>}</FinanceDialog></div>;
}
