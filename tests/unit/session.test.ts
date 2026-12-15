import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ getUser: vi.fn(), redirect: vi.fn((path: string) => { throw new Error(`redirect:${path}`); }) }));
vi.mock("server-only", () => ({}));
vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getUser: mocks.getUser } }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [] }) }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
import { requireUser, currentUser } from "@/lib/auth/server";
beforeEach(() => {
  vi.resetAllMocks(); vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  mocks.redirect.mockImplementation((path: string) => { throw new Error(`redirect:${path}`); });
});
it("redirects unauthenticated and expired sessions independently of proxy", async () => {
  mocks.getUser.mockResolvedValue({ data: { user: null }, error: { message: "expired" } });
  await expect(requireUser()).rejects.toThrow("redirect:/login");
});
it("does not trust an unconfirmed identity", async () => {
  mocks.getUser.mockResolvedValue({ data: { user: { id: "ana" } }, error: null });
  expect(await currentUser()).toBeNull();
});
it("returns a provider-verified confirmed user", async () => {
  const identity = { id: "ana", email_confirmed_at: "2026-10-15" };
  mocks.getUser.mockResolvedValue({ data: { user: identity }, error: null });
  expect(await requireUser()).toEqual(identity);
});
