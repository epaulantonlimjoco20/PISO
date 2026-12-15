vi.mock("@/lib/security/rate-limit", () => ({ enforceRateLimit: vi.fn(), enforceAuthRate: vi.fn() }));
import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ identity: vi.fn(), provision: vi.fn(), transaction: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/server", () => ({ currentUser: mocks.identity }));
vi.mock("@/lib/auth/profile", () => ({ ensureProfile: mocks.provision }));
vi.mock("@/features/onboarding/repository", () => ({ setupRepository: { transaction: mocks.transaction } }));
import { POST } from "@/app/api/onboarding/route";
import { emptySetup } from "@/features/onboarding/domain";
beforeEach(() => { vi.resetAllMocks(); mocks.provision.mockResolvedValue({ preferences: { timezone: "Asia/Manila" } }); vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000"); });
const request = (body: unknown) => new Request("http://localhost:3000/api/onboarding", { method: "POST", headers: { origin: "http://localhost:3000", "Content-Type": "application/json" }, body: JSON.stringify(body) });
it("rejects unauthenticated mutations without opening a transaction", async () => {
  mocks.identity.mockResolvedValue(null); expect((await POST(request({}))).status).toBe(401); expect(mocks.transaction).not.toHaveBeenCalled();
});
it("derives ownership from verified identity, ignoring a submitted user ID", async () => {
  mocks.identity.mockResolvedValue({ id: "ana" }); mocks.transaction.mockResolvedValue({ version: 1 });
  expect((await POST(request({ userId: "bea", payload: { ...emptySetup, walletName: "Cash", userId: "bea" }, version: 0, step: 5, finish: true }))).status).toBe(200);
  expect(mocks.transaction.mock.calls[0][0]).toBe("ana");
});
it("rejects invalid centavos server-side", async () => {
  mocks.identity.mockResolvedValue({ id: "ana" });
  expect((await POST(request({ payload: { ...emptySetup, walletName: "Cash", openingBalance: "1.234" }, version: 0, step: 5, finish: true }))).status).toBe(400);
  expect(mocks.transaction).not.toHaveBeenCalled();
});
