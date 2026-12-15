import { beforeEach, expect, it, vi } from "vitest";
import type { User } from "@supabase/supabase-js";
const mocks = vi.hoisted(() => ({ userUpsert: vi.fn(), preferenceUpsert: vi.fn(), find: vi.fn(), current: vi.fn(), redirect: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ getDb: () => ({ user: { upsert: mocks.userUpsert, findUniqueOrThrow: mocks.find }, userPreferences: { upsert: mocks.preferenceUpsert } }) }));
vi.mock("@/lib/auth/server", () => ({ requireUser: mocks.current }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
import { ensureProfile, requireProfile } from "@/lib/auth/profile";
const identity: User = { id: "ana", email_confirmed_at: "2026-10-15", user_metadata: { display_name: "Ana" }, app_metadata: {}, aud: "authenticated", created_at: "2026-10-15T00:00:00Z" };
beforeEach(() => { vi.resetAllMocks(); mocks.redirect.mockImplementation((path: string) => { throw new Error(`redirect:${path}`); }); });
it("refuses profile creation for an unconfirmed identity", async () => {
  await expect(ensureProfile({ ...identity, email_confirmed_at: undefined })).rejects.toThrow("Verified identity required"); expect(mocks.userUpsert).not.toHaveBeenCalled();
});
it("refuses access while account deletion is being processed",async()=>{
  mocks.find.mockResolvedValue({id:"ana",deletionStartedAt:new Date()});await expect(ensureProfile(identity)).rejects.toMatchObject({status:410});
});
it("provisions using UUID-keyed no-overwrite upserts and repairs missing preferences", async () => {
  mocks.find.mockResolvedValue({ id: "ana", displayName: "Edited name" });
  await ensureProfile(identity); await ensureProfile(identity);
  expect(mocks.userUpsert).toHaveBeenLastCalledWith({ where: { id: "ana" }, create: { id: "ana", displayName: "Ana" }, update: {} });
  expect(mocks.preferenceUpsert).toHaveBeenCalledTimes(2);
  expect(mocks.preferenceUpsert).toHaveBeenLastCalledWith({ where: { userId: "ana" }, create: { userId: "ana" }, update: {} });
});
it("redirects a verified user with incomplete onboarding before showing private data", async () => {
  mocks.current.mockResolvedValue(identity); mocks.find.mockResolvedValue({ id: "ana", onboardedAt: null });
  await expect(requireProfile(true)).rejects.toThrow("redirect:/onboarding");
});
