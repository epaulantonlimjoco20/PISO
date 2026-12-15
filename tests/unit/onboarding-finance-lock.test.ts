import { beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ transaction: vi.fn(), lock: vi.fn(), wallet: vi.fn(), create: vi.fn(), schedule: vi.fn(), plan: vi.fn(), user: vi.fn() }));
vi.mock("@/lib/db", () => ({ getDb: () => ({ $transaction: mocks.transaction }) }));
import { setupRepository } from "@/features/onboarding/repository";
import { emptySetup } from "@/features/onboarding/domain";
beforeEach(() => {
  vi.resetAllMocks(); mocks.lock.mockResolvedValue([{id:"owner",deletionStartedAt:null}]);
  mocks.transaction.mockImplementation(work => work({ $queryRaw: mocks.lock, wallet: { findUnique: mocks.wallet, create: mocks.create }, incomeSchedule: { upsert: mocks.schedule }, setupPlan: { upsert: mocks.plan }, user: { findUniqueOrThrow: async () => ({ onboardedAt: new Date() }), update: mocks.user } }));
  mocks.wallet.mockResolvedValue({ name: "Cash", type: "CASH", openingBalanceCentavos: 200000n, includeInSpendable: false });
});
it("rejects attempts to rewrite the initial opening balance through onboarding", async () => {
  await expect(setupRepository.transaction("owner", tx => tx.finalize({ ...emptySetup, walletName: "Cash", openingBalance: "9999" }))).rejects.toMatchObject({ status: 409 });
  expect(mocks.lock).toHaveBeenCalled(); expect(mocks.create).not.toHaveBeenCalled(); expect(mocks.schedule).not.toHaveBeenCalled(); expect(mocks.user).not.toHaveBeenCalled();
});
it("allows routine changes without rewriting the existing wallet or spending preference", async () => {
  await setupRepository.transaction("owner", tx => tx.finalize({ ...emptySetup, walletName: "Cash", openingBalance: "2000", frequency: "WEEKLY" }));
  expect(mocks.create).not.toHaveBeenCalled(); expect(mocks.schedule).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "owner" }, update: expect.objectContaining({ frequency: "WEEKLY" }) })); expect(mocks.user).toHaveBeenCalled();
});
