vi.mock("@/lib/security/rate-limit", () => ({ enforceRateLimit: vi.fn(), enforceAuthRate: vi.fn() }));
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ identity: vi.fn(), mutate: vi.fn(), simulate: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/features/finance/service", () => ({ financeIdentity: mocks.identity }));
vi.mock("@/features/planning/service", () => ({ mutatePlanning: mocks.mutate, simulatePlanning: mocks.simulate }));
import { POST as mutate } from "@/app/api/planning/route";
import { POST as simulate } from "@/app/api/planning/simulate/route";
import { FinanceError } from "@/features/finance/domain";
const request = (origin = "http://localhost:3000", body = JSON.stringify({ name: "Shoes", userId: "foreign" })) => new Request("http://localhost:3000/api/planning", { method: "POST", headers: { origin, "Content-Type": "application/json" }, body });
beforeEach(() => { vi.resetAllMocks(); vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000"); mocks.identity.mockResolvedValue({ id: "verified-owner" }); });
afterEach(() => vi.unstubAllEnvs());
it("independently authenticates both planning writes and read-only simulations", async () => {
  mocks.identity.mockRejectedValue(new FinanceError("Log in.", 401));
  for (const handler of [mutate, simulate]) expect((await handler(request())).status).toBe(401);
  expect(mocks.mutate).not.toHaveBeenCalled(); expect(mocks.simulate).not.toHaveBeenCalled();
});
it("rejects foreign origins and oversized or malformed planning payloads", async () => {
  for (const handler of [mutate, simulate]) {
    expect((await handler(request("https://foreign.example"))).status).toBe(403);
    expect((await handler(request("http://localhost:3000", "{") )).status).toBe(400);
    expect((await handler(request("http://localhost:3000", JSON.stringify({ note: "x".repeat(17000) })))).status).toBe(413);
  }
  expect(mocks.mutate).not.toHaveBeenCalled(); expect(mocks.simulate).not.toHaveBeenCalled();
});
it("routes simulation only to the read-only service and sanitizes failures", async () => {
  mocks.simulate.mockResolvedValue({ outcome: "FITS" }); expect((await simulate(request())).status).toBe(200); expect(mocks.mutate).not.toHaveBeenCalled();
  mocks.mutate.mockRejectedValue(new Error("private SQL credentials")); const response = await mutate(request()); expect(response.status).toBe(503); expect(JSON.stringify(await response.json())).not.toContain("private SQL");
  mocks.simulate.mockRejectedValue(new FinanceError("Wallet not found.", 404)); expect((await simulate(request())).status).toBe(404);
});
