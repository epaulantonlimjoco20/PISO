vi.mock("@/lib/security/rate-limit", () => ({ enforceRateLimit: vi.fn(), enforceAuthRate: vi.fn() }));
import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ identity: vi.fn(), find: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/features/finance/service", () => ({ financeIdentity: mocks.identity }));
vi.mock("@/lib/db", () => ({ getDb: () => ({ $transaction: async (work: (tx: unknown) => Promise<unknown>) => work({ financialTransaction: { findMany: mocks.find } }) }) }));
import { GET } from "@/app/api/finance/export/route";
import { FinanceError } from "@/features/finance/domain";
beforeEach(() => { vi.resetAllMocks(); mocks.identity.mockResolvedValue({ id: "verified-owner" }); mocks.find.mockResolvedValue([]); });
it("exports only the authenticated ownership scope and applies selected filters", async () => {
  const response = await GET(new Request("http://localhost:3000/api/finance/export?userId=foreign&type=EXPENSE&search=coffee&start=2026-10-01"));
  expect(response.status).toBe(200); expect(response.headers.get("content-type")).toContain("text/csv"); expect(response.headers.get("cache-control")).toContain("no-store");
  const query = mocks.find.mock.calls[0][0]; expect(query.where).toMatchObject({ userId: "verified-owner", type: "EXPENSE", deletedAt: null }); expect(query.where.AND).toHaveLength(1); expect(query.take).toBe(5001);
});
it("rejects anonymous export before reading financial records", async () => {
  mocks.identity.mockRejectedValue(new FinanceError("Log in again.", 401)); expect((await GET(new Request("http://localhost:3000/api/finance/export"))).status).toBe(401); expect(mocks.find).not.toHaveBeenCalled();
});
it("explains the export limit rather than silently truncating history", async () => {
  mocks.find.mockResolvedValue(new Array(5001).fill({})); const response = await GET(new Request("http://localhost:3000/api/finance/export")); expect(response.status).toBe(413); expect((await response.json()).error).toMatch(/Narrow the date range/);
});
