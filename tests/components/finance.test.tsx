import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh, replace: vi.fn() }) }));
import { WalletForm, EntryForm } from "@/features/finance/forms";
import type { FinanceOptions } from "@/features/finance/read";
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
const options: FinanceOptions = { wallets: [{ id: "10000000-0000-4000-8000-000000000001", userId: "owner", name: "Cash", type: "CASH", openingBalanceCentavos: 100000n, balanceCentavos: "100000", includeInSpendable: true, icon: "cash", archivedAt: null, version: 0 }, { id: "10000000-0000-4000-8000-000000000002", userId: "owner", name: "GCash", type: "EWALLET", openingBalanceCentavos: 0n, balanceCentavos: "0", includeInSpendable: true, icon: "phone", archivedAt: null, version: 0 }], categories: [], today: "2026-10-15", hideBalances: false };
it("creates a wallet with exact text money and a generated submission key", async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: "created", message: "Saved" }) }); vi.stubGlobal("fetch", fetch); render(<WalletForm />);
  fireEvent.change(screen.getByLabelText("Wallet name"), { target: { value: "Pocket" } }); fireEvent.change(screen.getByLabelText("Opening balance (PHP)"), { target: { value: "123.45" } }); fireEvent.click(screen.getByRole("button", { name: "Create wallet" }));
  await screen.findByRole("status"); const input = JSON.parse(fetch.mock.calls[0][1].body); expect(input).toMatchObject({ name: "Pocket", openingBalance: "123.45", action: "wallet.create", includeInSpendable: true }); expect(input.key).toMatch(/^[0-9a-f-]{36}$/); expect(mocks.refresh).toHaveBeenCalled();
});
it("preserves inputs and the same submission key after an uncertain network failure", async () => {
  const fetch = vi.fn().mockRejectedValue(new Error("network")); vi.stubGlobal("fetch", fetch); render(<WalletForm />);
  fireEvent.change(screen.getByLabelText("Wallet name"), { target: { value: "Pocket" } }); fireEvent.click(screen.getByRole("button", { name: "Create wallet" })); await screen.findByRole("alert");
  expect(screen.getByLabelText("Wallet name")).toHaveValue("Pocket"); fireEvent.click(screen.getByRole("button", { name: "Create wallet" }));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2)); expect(JSON.parse(fetch.mock.calls[0][1].body).key).toBe(JSON.parse(fetch.mock.calls[1][1].body).key);
});
it("requires explicit transfer confirmation and shows both wallet names", async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: "transfer", message: "Saved" }) }); vi.stubGlobal("fetch", fetch); render(<EntryForm options={options} initialType="TRANSFER" />);
  fireEvent.change(screen.getByLabelText("Amount (PHP)"), { target: { value: "400" } }); fireEvent.change(screen.getByLabelText("Destination wallet"), { target: { value: options.wallets[1].id } });
  fireEvent.click(screen.getByRole("button", { name: "Confirm transfer" })); expect(fetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Confirm transfer" })); await screen.findByRole("status");
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({ amount: "400", walletId: options.wallets[0].id, destinationWalletId: options.wallets[1].id, type: "TRANSFER" });
});
