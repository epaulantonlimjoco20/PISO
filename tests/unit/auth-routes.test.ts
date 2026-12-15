vi.mock("@/lib/security/rate-limit", () => ({ enforceRateLimit: vi.fn(), enforceAuthRate: vi.fn() }));
import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  client: { auth: { signInWithPassword: vi.fn(), signUp: vi.fn(), signOut: vi.fn(), resend: vi.fn(), resetPasswordForEmail: vi.fn(), getUser: vi.fn(), updateUser: vi.fn() } },
  destination: vi.fn(), cooldown: vi.fn(), cookieGet: vi.fn(), cookieDelete: vi.fn(), consume: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/server", () => ({ createAuthClient: async () => mocks.client }));
vi.mock("@/lib/auth/profile", () => ({ destinationFor: mocks.destination }));
vi.mock("@/lib/auth/throttle", () => ({ enforceCooldown: mocks.cooldown }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: mocks.cookieGet, delete: mocks.cookieDelete }) }));
vi.mock("@/lib/db", () => ({ getDb: () => ({ recoveryGrant: { deleteMany: mocks.consume } }) }));
import { POST } from "@/app/auth/[action]/route";
import { enforceAuthRate } from "@/lib/security/rate-limit";
import { RequestError } from "@/lib/http";

function post(action: string, body: Record<string, unknown>, origin = "http://localhost:3000") {
  return POST(new Request(`http://localhost:3000/auth/${action}`, { method: "POST", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify(body) }), { params: Promise.resolve({ action }) });
}
beforeEach(() => { vi.resetAllMocks(); vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000"); vi.stubEnv("DATABASE_URL", "postgresql://unused-test-connection"); });
describe("authentication handlers", () => {
  it("blocks provider login on rate exhaustion",async()=>{
    vi.mocked(enforceAuthRate).mockRejectedValueOnce(new RequestError("Wait.",429,undefined,900));
    const response=await post("login",{email:"ana@example.com",password:"password"});expect(response.status).toBe(429);expect(mocks.client.auth.signInWithPassword).not.toHaveBeenCalled();
  });
  it("keeps provider signup closed behind the release gate",async()=>{
    vi.stubEnv("PISO_REGISTRATION_ENABLED","false");
    try{expect((await post("signup",{displayName:"Ana",email:"ana@example.com",password:"my long passphrase",confirmPassword:"my long passphrase"})).status).toBe(503);expect(mocks.client.auth.signUp).not.toHaveBeenCalled();}finally{vi.unstubAllEnvs();}
  });
  it("rejects cross-origin requests before calling the provider", async () => {
    expect((await post("login", {}, "https://attacker.example")).status).toBe(403);
    expect(mocks.client.auth.signInWithPassword).not.toHaveBeenCalled();
  });
  it("validates registration on the server", async () => {
    const response = await post("signup", { email: "bad" });
    expect(response.status).toBe(400); expect(mocks.client.auth.signUp).not.toHaveBeenCalled();
  });
  it("does not provision a profile for an unconfirmed signup", async () => {
    mocks.client.auth.signUp.mockResolvedValue({ data: { session: null, user: { id: "u" } }, error: null });
    const response = await post("signup", { displayName: "Ana", email: "ana@example.com", password: "my long passphrase", confirmPassword: "my long passphrase" });
    expect(response.status).toBe(200); expect((await response.json()).redirect).toBe("/verify-email"); expect(mocks.destination).not.toHaveBeenCalled();
  });
  it("redirects a verified login using the saved profile", async () => {
    const user = { id: "ana", email_confirmed_at: "2026-10-15" };
    mocks.client.auth.signInWithPassword.mockResolvedValue({ data: { user }, error: null }); mocks.destination.mockResolvedValue("/onboarding");
    const response = await post("login", { email: "ana@example.com", password: "password" });
    expect((await response.json()).redirect).toBe("/onboarding"); expect(mocks.destination).toHaveBeenCalledWith(user);
  });
  it("uses the same generic login error for bad credentials and unconfirmed accounts", async () => {
    mocks.client.auth.signInWithPassword.mockResolvedValueOnce({ data: {}, error: { code: "invalid_credentials", status: 400 } }).mockResolvedValueOnce({ data: { user: { id: "u" } }, error: null });
    const first = await post("login", { email: "a@example.com", password: "bad" });
    const second = await post("login", { email: "b@example.com", password: "bad" });
    expect(first.status).toBe(401); expect(await first.json()).toEqual(await second.json()); expect(mocks.destination).not.toHaveBeenCalled();
  });
  it("requests password recovery through the provider without account enumeration", async () => {
    mocks.client.auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    const response = await post("forgot", { email: "nobody@example.com" });
    expect(response.status).toBe(200); expect((await response.json()).message).toMatch(/If this address is eligible/);
    expect(mocks.cooldown).toHaveBeenCalledWith("forgot", "nobody@example.com");
  });
  it("reports provider network failures instead of claiming an email request succeeded", async () => {
    mocks.client.auth.resetPasswordForEmail.mockResolvedValue({ error: { status: 0 } });
    expect((await post("forgot", { email: "ana@example.com" })).status).toBe(503);
  });
  it("logs out globally and removes the recovery cookie", async () => {
    mocks.client.auth.signOut.mockResolvedValue({ error: null });
    expect((await (await post("logout", {})).json()).redirect).toBe("/login");
    expect(mocks.client.auth.signOut).toHaveBeenCalledWith({ scope: "global" }); expect(mocks.cookieDelete).toHaveBeenCalledWith("piso-recovery");
  });
  it("rejects an expired reset session", async () => {
    mocks.client.auth.getUser.mockResolvedValue({ data: { user: null }, error: { message: "expired" } });
    expect((await post("reset", { password: "my new long passphrase", confirmPassword: "my new long passphrase" })).status).toBe(401);
    expect(mocks.client.auth.updateUser).not.toHaveBeenCalled();
  });
  it("rejects a recovery grant belonging to another user", async () => {
    mocks.client.auth.getUser.mockResolvedValue({ data: { user: { id: "bea", email_confirmed_at: "2026-10-15" } }, error: null });
    mocks.cookieGet.mockReturnValue({ value: "opaque-grant" }); mocks.consume.mockResolvedValue({ count: 0 });
    expect((await post("reset", { password: "my new long passphrase", confirmPassword: "my new long passphrase" })).status).toBe(401);
    expect(mocks.consume.mock.calls[0][0].where.userId).toBe("bea"); expect(mocks.client.auth.updateUser).not.toHaveBeenCalled();
  });
  it("updates a password only after consuming the user's recovery grant", async () => {
    mocks.client.auth.getUser.mockResolvedValue({ data: { user: { id: "ana", email_confirmed_at: "2026-10-15" } }, error: null });
    mocks.cookieGet.mockReturnValue({ value: "opaque-grant" }); mocks.consume.mockResolvedValue({ count: 1 });
    mocks.client.auth.updateUser.mockResolvedValue({ error: null }); mocks.client.auth.signOut.mockResolvedValue({ error: null });
    const response = await post("reset", { password: "my new long passphrase", confirmPassword: "my new long passphrase" });
    expect((await response.json()).redirect).toBe("/login?reset=success");
    expect(mocks.client.auth.updateUser).toHaveBeenCalledWith({ password: "my new long passphrase" });
    expect(mocks.client.auth.signOut).toHaveBeenCalledWith({ scope: "global" });
    expect(mocks.consume.mock.invocationCallOrder[0]).toBeLessThan(mocks.client.auth.updateUser.mock.invocationCallOrder[0]);
  });
});
