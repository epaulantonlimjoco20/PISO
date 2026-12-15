import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }) }));
import { CycleForm, ReservationForm } from "@/features/planning/forms";
import { PurchaseSimulator } from "@/features/planning/simulator";
import { DailyGuide } from "@/features/planning/guide";
import type { PlanningWallet } from "@/features/planning/domain";
const wallets: PlanningWallet[] = [{ id: "10000000-0000-4000-8000-000000000001", name: "Cash", balanceCentavos: "100000", archivedAt: null, includeInSpendable: true }, { id: "10000000-0000-4000-8000-000000000002", name: "Bank", balanceCentavos: "10000", archivedAt: null, includeInSpendable: true }];
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
it("submits all chosen wallets rather than losing repeated form values", async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: "created", message: "Saved" }) }); vi.stubGlobal("fetch", fetch);
  render(<CycleForm wallets={wallets} today="2026-10-17" suggestedEnd="2026-10-19" />);
  fireEvent.click(screen.getByRole("button", { name: "Start budget cycle" })); await screen.findByRole("status");
  expect(fetch.mock.calls[0][0]).toBe("/api/planning"); expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({ walletIds: wallets.map(wallet => wallet.id), startDate: "2026-10-17", endDate: "2026-10-19", action: "cycle.create" });
});
it("keeps reservation fields after a recoverable funding error", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: "Insufficient unreserved funds", fields: { fundedAmount: "Reduce funding" } }) }));
  render(<ReservationForm wallets={wallets} reservations={[]} />);
  fireEvent.change(screen.getByLabelText("Reservation name"), { target: { value: "Tuition" } });
  fireEvent.change(screen.getByLabelText("Planned amount (PHP)"), { target: { value: "2000" } });
  fireEvent.change(screen.getByLabelText("Funded amount (PHP)"), { target: { value: "2000" } });
  fireEvent.click(screen.getByRole("button", { name: "Create reservation" })); await screen.findByRole("alert");
  expect(screen.getByLabelText("Reservation name")).toHaveValue("Tuition"); expect(screen.getByText("Reduce funding")).toBeVisible();
});
it("simulates through a separate endpoint and clears stale results when inputs change", async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ name: "Shoes", purchaseDate: "2026-10-17", outcome: "USES_RESERVED", walletBalanceCentavos: "100000", walletReservedCentavos: "60000", walletAvailableCentavos: "40000", walletAfterCentavos: "50000", availableAfterCentavos: "-10000", cycleAvailableCentavos: "40000", cycleAvailableAfterCentavos: "-10000", currentDailyCentavos: "10000", revisedDailyCentavos: "-2500", affectsCycle: true, canCover: true, shortfall: true }) }); vi.stubGlobal("fetch", fetch);
  render(<PurchaseSimulator wallets={wallets} today="2026-10-17" />);
  fireEvent.change(screen.getByLabelText("Item name"), { target: { value: "Shoes" } }); fireEvent.change(screen.getByLabelText("Item price (PHP)"), { target: { value: "500" } }); fireEvent.click(screen.getByRole("button", { name: "Check this purchase" }));
  await screen.findByText("Would require reserved funds"); expect(fetch.mock.calls[0][0]).toBe("/api/planning/simulate"); expect(screen.getByRole("button", { name: "Create a savings goal" })).toBeEnabled();
  fireEvent.change(screen.getByLabelText("Item price (PHP)"), { target: { value: "100" } }); await waitFor(() => expect(screen.queryByText("Would require reserved funds")).not.toBeInTheDocument());
});
it("provides honest setup, expired and hidden-balance states", () => {
  const view = render(<DailyGuide guide={null} />); expect(screen.getByText("Set up your daily guide →")).toBeVisible();
  view.rerender(<DailyGuide guide={{ asOf: "2026-10-20", status: "EXPIRED", eligibleCentavos: "100000", reservedCentavos: "10000", availableCentavos: "90000", dailyCentavos: null, remainingDays: 0, totalDays: 3, elapsedDays: 3, eligibleWalletIds: [wallets[0].id] }} hideBalances />);
  expect(screen.getByRole("status")).toHaveTextContent("cycle has ended"); expect(screen.queryByText("₱1,000.00")).not.toBeInTheDocument();
});
