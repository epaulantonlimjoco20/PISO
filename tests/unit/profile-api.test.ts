vi.mock("@/lib/security/rate-limit", () => ({ enforceRateLimit: vi.fn(), enforceAuthRate: vi.fn() }));
import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ identity: vi.fn(), provision: vi.fn(), updateUser: vi.fn(), updatePreferences: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/server", () => ({ currentUser: mocks.identity }));
vi.mock("@/lib/auth/profile", () => ({ ensureProfile: mocks.provision }));
vi.mock("@/lib/db", () => ({ getDb: () => ({ $transaction: async (work: (tx: unknown) => Promise<unknown>) => work({ user: { update: mocks.updateUser }, userPreferences: { update: mocks.updatePreferences } }) }) }));
import { POST, PATCH } from "@/app/api/profile/route";
beforeEach(() => { vi.resetAllMocks(); vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000"); });
const valid = { displayName: "Ana", timezone: "Asia/Manila", theme: "LIGHT", currency: "PHP", language: "en", hideBalances: true, notificationsEnabled: false };
const request = (body: unknown) => new Request("http://localhost:3000/api/profile", { method: "POST", headers: { origin: "http://localhost:3000", "Content-Type": "application/json" }, body: JSON.stringify(body) });
it("rejects unauthenticated profile updates", async () => {
  mocks.identity.mockResolvedValue(null); expect((await POST(request(valid))).status).toBe(401); expect(mocks.updateUser).not.toHaveBeenCalled();
});
it("ignores submitted owners for profile and preferences", async () => {
  mocks.identity.mockResolvedValue({ id: "ana" }); expect((await POST(request({ ...valid, userId: "bea", id: "bea" }))).status).toBe(200);
  expect(mocks.updateUser).toHaveBeenCalledWith({ where: { id: "ana" }, data: { displayName: "Ana" } });
  expect(mocks.updatePreferences.mock.calls[0][0].where).toEqual({ userId: "ana" });
});
it("rejects malformed preference values before a write", async () => {
  mocks.identity.mockResolvedValue({ id: "ana" }); expect((await POST(request({ ...valid, hideBalances: "false", theme: "other" }))).status).toBe(400);
  expect(mocks.updateUser).not.toHaveBeenCalled(); expect(mocks.updatePreferences).not.toHaveBeenCalled();
});
it("updates only the verified owner's privacy preference without changing notifications", async () => {
  mocks.identity.mockResolvedValue({ id:"ana" });
  const response=await PATCH(new Request("http://localhost:3000/api/profile",{method:"PATCH",headers:{origin:"http://localhost:3000","Content-Type":"application/json"},body:JSON.stringify({hideBalances:true,userId:"bea"})}));
  expect(response.status).toBe(200); expect(mocks.updateUser).not.toHaveBeenCalled();
  expect(mocks.updatePreferences).toHaveBeenCalledWith({where:{userId:"ana"},data:{hideBalances:true}});
});
it("rejects anonymous, cross-origin and malformed privacy patches before writing", async () => {
  const patch=(origin:string,value:unknown)=>new Request("http://localhost:3000/api/profile",{method:"PATCH",headers:{origin,"Content-Type":"application/json"},body:JSON.stringify({hideBalances:value})});
  mocks.identity.mockResolvedValue(null); expect((await PATCH(patch("http://localhost:3000",true))).status).toBe(401);
  mocks.identity.mockResolvedValue({id:"ana"}); expect((await PATCH(patch("https://another.test",true))).status).toBe(403);
  expect((await PATCH(patch("http://localhost:3000","false"))).status).toBe(400); expect(mocks.updatePreferences).not.toHaveBeenCalled();
});
it("preserves notification preferences when saving unrelated profile changes", async () => {
  mocks.identity.mockResolvedValue({id:"ana"}); expect((await POST(request({...valid,updateNotifications:false}))).status).toBe(200);
  const data=mocks.updatePreferences.mock.calls[0][0].data;
  expect(data).not.toHaveProperty("billNotifications"); expect(data).not.toHaveProperty("budgetNotifications"); expect(data).not.toHaveProperty("milestoneNotifications");
});
