import { beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ profile: vi.fn(), findFirst: vi.fn(), notFound: vi.fn() }));
vi.mock("@/lib/auth/profile", () => ({ requireProfile: mocks.profile }));
vi.mock("@/lib/db", () => ({ getDb: () => ({ wallet: { findFirst: mocks.findFirst } }) }));
vi.mock("next/navigation", () => ({ notFound: mocks.notFound }));
import WalletPage from "@/app/app/wallets/[id]/page";
beforeEach(() => { vi.resetAllMocks(); mocks.notFound.mockImplementation(() => { throw new Error("not-found"); }); });
it("scopes wallet lookup to the current user and returns 404 for foreign wallets", async () => {
  mocks.profile.mockResolvedValue({ id: "ana" }); mocks.findFirst.mockResolvedValue(null);
  const id = "10000000-0000-4000-8000-000000000001";
  await expect(WalletPage({ params: Promise.resolve({ id }) })).rejects.toThrow("not-found");
  expect(mocks.findFirst).toHaveBeenCalledWith({ where: { id, userId: "ana" } });
});
it("rejects malformed IDs without querying the database", async () => {
  mocks.profile.mockResolvedValue({ id: "ana" });
  await expect(WalletPage({ params: Promise.resolve({ id: "bad" }) })).rejects.toThrow("not-found"); expect(mocks.findFirst).not.toHaveBeenCalled();
});
