import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ identity: vi.fn(), read: vi.fn(), rate: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/features/finance/service", () => ({ financeIdentity: mocks.identity }));
vi.mock("@/features/finance/category-suggestion-read", () => ({ categorySuggestionFor: mocks.read }));
vi.mock("@/lib/security/rate-limit", () => ({ enforceRateLimit: mocks.rate }));
import { POST } from "@/app/api/finance/category-suggestion/route";
import { FinanceError } from "@/features/finance/domain";
import { RequestError } from "@/lib/http";
function request(body: unknown = { merchant: "Cafe 7", userId: "foreign" }, origin = "http://localhost:3000", contentType = "application/json") {
  return new Request("http://localhost:3000/api/finance/category-suggestion", { method: "POST", headers: { ...(origin ? { origin } : {}), "Content-Type": contentType }, body: JSON.stringify(body) });
}
beforeEach(() => { vi.resetAllMocks(); vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000"); mocks.identity.mockResolvedValue({ id: "verified" }); mocks.read.mockResolvedValue(null); });
afterEach(() => vi.unstubAllEnvs());
it("rejects anonymous, incomplete and frozen accounts before reading any history", async () => {
  for (const status of [401, 403, 410]) { mocks.identity.mockRejectedValue(new FinanceError("Unavailable.", status)); expect((await POST(request())).status).toBe(status); }
  expect(mocks.read).not.toHaveBeenCalled(); expect(mocks.rate).not.toHaveBeenCalled();
});
it("rejects missing or foreign origins, malformed types and oversized bodies", async () => {
  expect((await POST(request({}, ""))).status).toBe(403);
  expect((await POST(request({}, "https://foreign.test"))).status).toBe(403);
  expect((await POST(request({}, undefined, "text/plain"))).status).toBe(415);
  expect((await POST(request({ merchant: "a".repeat(17000) }))).status).toBe(413);
  for (const merchant of [null, [], {}, "", "x".repeat(121)]) expect((await POST(request({ merchant }))).status).toBe(400);
  expect(mocks.read).not.toHaveBeenCalled();
});
it("ignores forged ownership and returns private minimal results", async () => {
  mocks.read.mockResolvedValue({ categoryId: "food", categoryName: "Food", explanation: "Past expenses." });
  const response = await POST(request());
  expect(response.status).toBe(200); expect(response.headers.get("Cache-Control")).toBe("private, no-store"); expect(response.headers.get("Vary")).toBe("Cookie");
  expect(mocks.read).toHaveBeenCalledWith("verified", "Cafe 7");
  expect(mocks.rate).toHaveBeenCalledWith("account:category-suggestion", "verified", 20, 60);
  expect(await response.json()).toEqual({ suggestion: { categoryId: "food", categoryName: "Food", explanation: "Past expenses." } });
});
it("treats no history as a successful empty result and fails closed on rate exhaustion", async () => {
  expect(await (await POST(request())).json()).toEqual({ suggestion: null });
  mocks.read.mockClear(); mocks.rate.mockRejectedValue(new RequestError("Wait.", 429, undefined, 60));
  const response = await POST(request()); expect(response.status).toBe(429); expect(response.headers.get("Retry-After")).toBe("60"); expect(mocks.read).not.toHaveBeenCalled();
});
it("redacts unexpected query failures", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try { mocks.read.mockRejectedValue(new Error("private merchant database password")); const response = await POST(request()); expect(response.status).toBe(503); expect(JSON.stringify(await response.json())).not.toContain("password"); expect(JSON.stringify(log.mock.calls)).not.toContain("merchant"); } finally { log.mockRestore(); }
});
