import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {}, replace() {} }) }));
import { EntryForm } from "@/features/finance/forms";
import type { FinanceOptions } from "@/features/finance/read";
const options: FinanceOptions = {
  wallets: [{ id: "cash", userId: "owner", name: "Cash", type: "CASH", openingBalanceCentavos: 100000n, balanceCentavos: "100000", includeInSpendable: true, icon: "cash", archivedAt: null, version: 0 }],
  categories: ["Food", "Groceries"].map(name => ({ id: name.toLowerCase(), userId: "owner", name, isIncome: false, archivedAt: null, icon: "food", color: "green", version: 0 })), today: "2026-10-19", hideBalances: false,
};
const suggestion = { categoryId: "food", categoryName: "Food", explanation: "Based on your past expenses in PISO." };
const response = (value: unknown, ok = true) => ({ ok, json: async () => value });
function merchant(value = "Cafe 7") { fireEvent.change(screen.getByLabelText("Merchant or description (optional)"), { target: { value } }); }
function request() { fireEvent.click(screen.getByRole("button", { name: "Suggest category" })); }
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
it("never auto-applies or saves a suggestion, and lets the user override it before explicit save", async () => {
  const fetcher = vi.fn().mockResolvedValue(response({ suggestion })); vi.stubGlobal("fetch", fetcher); render(<EntryForm options={options} />);
  merchant(); request(); await screen.findByRole("button", { name: "Use suggestion" });
  expect(screen.getByLabelText("Category")).toHaveValue(""); expect(fetcher).toHaveBeenCalledTimes(1); expect(fetcher.mock.calls[0][0]).toBe("/api/finance/category-suggestion");
  fireEvent.click(screen.getByRole("button", { name: "Use suggestion" })); expect(screen.getByLabelText("Category")).toHaveValue("food"); expect(screen.getByLabelText("Category")).toHaveFocus(); expect(fetcher).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText("Category"), { target: { value: "groceries" } }); fireEvent.change(screen.getByLabelText("Amount (PHP)"), { target: { value: "1.23" } });
  fetcher.mockResolvedValue(response({ id: "saved", message: "Saved" })); fireEvent.click(screen.getByRole("button", { name: "Record expense" })); await screen.findByText("Saved");
  expect(JSON.parse(fetcher.mock.calls[1][1].body)).toMatchObject({ categoryId: "groceries", merchant: "Cafe 7", amount: "1.23", action: "transaction.create" });
  expect(screen.getByLabelText("Category")).toHaveValue(""); expect(screen.getByLabelText("Merchant or description (optional)")).toHaveValue(""); expect(screen.getByLabelText("Amount (PHP)")).toHaveValue("");
});
it("aborts and ignores an old merchant response even when the transport disregards abort", async () => {
  let resolve!: (value: unknown) => void;
  const fetcher = vi.fn().mockReturnValue(new Promise(done => { resolve = done; })); vi.stubGlobal("fetch", fetcher); render(<EntryForm options={options} />);
  merchant(); request(); const signal = fetcher.mock.calls[0][1].signal as AbortSignal;
  merchant("Different shop"); expect(signal.aborted).toBe(true);
  await act(async () => { resolve(response({ suggestion })); });
  expect(screen.queryByRole("button", { name: "Use suggestion" })).not.toBeInTheDocument(); expect(screen.getByLabelText("Category")).toHaveValue("");
});
it("preserves a manual choice made while a lookup is pending and discards it on type changes", async () => {
  let resolve!: (value: unknown) => void;
  const fetcher = vi.fn().mockReturnValue(new Promise(done => { resolve = done; })); vi.stubGlobal("fetch", fetcher); render(<EntryForm options={options} />);
  merchant(); request(); fireEvent.change(screen.getByLabelText("Category"), { target: { value: "groceries" } });
  await act(async () => { resolve(response({ suggestion })); }); expect(screen.getByLabelText("Category")).toHaveValue("groceries"); expect(screen.queryByRole("button", { name: "Use suggestion" })).not.toBeInTheDocument();
  request(); fireEvent.change(screen.getByLabelText("Transaction type"), { target: { value: "INCOME" } });
  await act(async () => { resolve(response({ suggestion })); }); expect(screen.queryByRole("button", { name: "Suggest category" })).not.toBeInTheDocument();
});
it("handles unknown history and unknown returned categories without changing a selection", async () => {
  const fetcher = vi.fn().mockResolvedValue(response({ suggestion: null })); vi.stubGlobal("fetch", fetcher); render(<EntryForm options={options} />); merchant(); request();
  await screen.findByText(/Not enough consistent matching history/); expect(screen.getByLabelText("Category")).toHaveValue("");
  fetcher.mockResolvedValue(response({ suggestion: { ...suggestion, categoryId: "foreign-or-archived" } })); request();
  await waitFor(() => expect(screen.getByRole("button", { name: "Suggest category" })).toBeEnabled()); expect(screen.queryByRole("button", { name: "Use suggestion" })).not.toBeInTheDocument();
});
it("keeps manual saving usable after a failed lookup and preserves details after a failed save", async () => {
  const fetcher = vi.fn().mockRejectedValue(new Error("network")); vi.stubGlobal("fetch", fetcher); render(<EntryForm options={options} />); merchant(); request();
  await screen.findByText(/Suggestions are unavailable/); expect(screen.getByRole("button", { name: "Record expense" })).toBeEnabled();
  fireEvent.change(screen.getByLabelText("Category"), { target: { value: "food" } }); fireEvent.change(screen.getByLabelText("Amount (PHP)"), { target: { value: "9.99" } });
  fireEvent.click(screen.getByRole("button", { name: "Record expense" })); await screen.findByRole("alert"); expect(screen.getByLabelText("Category")).toHaveValue("food"); expect(screen.getByLabelText("Merchant or description (optional)")).toHaveValue("Cafe 7"); expect(screen.getByLabelText("Amount (PHP)")).toHaveValue("9.99");
});
it("aborts work offline, disables both actions, and never queues a retry", async () => {
  let resolve!: (value: unknown) => void; const fetcher = vi.fn().mockReturnValue(new Promise(done => { resolve = done; })); vi.stubGlobal("fetch", fetcher); render(<EntryForm options={options} />); merchant(); request();
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false); act(() => { window.dispatchEvent(new Event("offline")); });
  expect(fetcher.mock.calls[0][1].signal.aborted).toBe(true); await act(async () => { resolve(response({ suggestion })); }); expect(screen.getByRole("button", { name: "Suggest category" })).toBeDisabled(); expect(screen.queryByRole("button", { name: "Use suggestion" })).not.toBeInTheDocument();
  online.mockReturnValue(true); act(() => { window.dispatchEvent(new Event("online")); }); expect(fetcher).toHaveBeenCalledTimes(1);
});
it("cleans up outstanding requests when a dialog/form unmounts", async () => {
  const fetcher = vi.fn().mockReturnValue(new Promise(() => {})); vi.stubGlobal("fetch", fetcher); const view = render(<EntryForm options={options} />); merchant(); request(); view.unmount(); expect(fetcher.mock.calls[0][1].signal.aborted).toBe(true);
});
