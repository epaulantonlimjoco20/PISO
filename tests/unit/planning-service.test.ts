import { beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ identity: vi.fn(), read: vi.fn(), execute: vi.fn(), repository: {} }));
vi.mock("@/features/finance/service", () => ({ financeIdentity: mocks.identity }));
vi.mock("@/features/planning/read", () => ({ planningData: mocks.read }));
vi.mock("@/features/planning/engine", () => ({ executePlanning: mocks.execute }));
vi.mock("@/features/planning/repository", () => ({ planningRepository: mocks.repository }));
import { mutatePlanning, simulatePlanning } from "@/features/planning/service";
beforeEach(() => {
  vi.resetAllMocks(); mocks.identity.mockResolvedValue({ id: "verified-owner", preferences: { timezone: "Asia/Manila" } });
  mocks.read.mockResolvedValue({ cycle: null, reservations: [], wallets: [{ id: "owned-wallet", name: "Cash", balanceCentavos: "100000", includeInSpendable: true, archivedAt: null }] });
});
it("derives mutation ownership from verified identity rather than browser userId", async () => {
  const input = { action: "reservation.create", userId: "forged-owner" }; await mutatePlanning(input);
  expect(mocks.execute).toHaveBeenCalledWith(mocks.repository, "verified-owner", input, expect.stringMatching(/^20\d{2}-\d{2}-\d{2}$/));
});
it("reads only the verified owner's snapshot and never invokes the mutation engine for simulation", async () => {
  const result = await simulatePlanning({ name: "Shoes", price: "500", walletId: "owned-wallet", userId: "forged-owner" });
  expect(mocks.read).toHaveBeenCalledWith("verified-owner", expect.any(String)); expect(result.walletAfterCentavos).toBe("50000"); expect(mocks.execute).not.toHaveBeenCalled();
});
it("rejects a foreign wallet and malformed simulation without a write", async () => {
  await expect(simulatePlanning({ name: "Shoes", price: "500", walletId: "foreign" })).rejects.toMatchObject({ status: 404 });
  mocks.read.mockClear(); await expect(simulatePlanning({ name: "Shoes", price: "NaN", walletId: "owned-wallet" })).rejects.toThrow(); expect(mocks.read).not.toHaveBeenCalled(); expect(mocks.execute).not.toHaveBeenCalled();
});
