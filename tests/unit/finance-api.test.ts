vi.mock("@/lib/security/rate-limit", () => ({ enforceRateLimit: vi.fn(), enforceAuthRate: vi.fn() }));
import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ identity: vi.fn(), mutate: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/features/finance/service", () => ({ financeIdentity: mocks.identity, mutateFinance: mocks.mutate }));
import { POST } from "@/app/api/finance/route";
import { FinanceError } from "@/features/finance/domain";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { RequestError } from "@/lib/http";
beforeEach(() => { vi.resetAllMocks(); vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000"); mocks.identity.mockResolvedValue({ id: "verified-owner" }); });
const request = (origin = "http://localhost:3000") => new Request("http://localhost:3000/api/finance", { method: "POST", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify({ action: "transaction.create", userId: "another-user" }) });
it("rejects unauthenticated financial writes independently of proxy", async () => {
  mocks.identity.mockRejectedValue(new FinanceError("Log in again.", 401)); expect((await POST(request())).status).toBe(401); expect(mocks.mutate).not.toHaveBeenCalled();
});
it("rejects cross-origin writes without running the financial engine", async () => {
  expect((await POST(request("https://attacker.example"))).status).toBe(403); expect(mocks.mutate).not.toHaveBeenCalled();
});
it("rejects exhausted write limits before running financial accounting",async()=>{
  vi.mocked(enforceRateLimit).mockRejectedValueOnce(new RequestError("Wait.",429,undefined,60));
  const response=await POST(request());expect(response.status).toBe(429);expect(response.headers.get("Retry-After")).toBe("60");expect(mocks.mutate).not.toHaveBeenCalled();
});
it("returns safe ownership and validation errors without internal details", async () => {
  mocks.mutate.mockRejectedValue(new FinanceError("Wallet not found.", 404)); expect((await POST(request())).status).toBe(404);
  mocks.mutate.mockRejectedValue(new Error("secret internal database path")); const result = await POST(request()); expect(result.status).toBe(503); expect(JSON.stringify(await result.json())).not.toContain("secret");
});
