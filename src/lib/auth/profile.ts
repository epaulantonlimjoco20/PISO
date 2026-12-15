import "server-only";
import type { User } from "@supabase/supabase-js";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/auth/server";
import { redirect } from "next/navigation";
import { accountDestination } from "./validation";
import { RequestError } from "@/lib/http";

/** Only a freshly verified Supabase identity may reach provisioning. Never provision on signup requests. */
export async function ensureProfile(identity: User) {
  if (!identity.email_confirmed_at) throw new Error("Verified identity required.");
  const raw: unknown = identity.user_metadata?.display_name;
  const displayName = typeof raw === "string" && raw.trim() ? raw.trim().slice(0, 80) : "PISO member";
  const db = getDb();
  await db.user.upsert({ where: { id: identity.id }, create: { id: identity.id, displayName }, update: {} });
  await db.userPreferences.upsert({ where: { userId: identity.id }, create: { userId: identity.id }, update: {} });
  const profile=await db.user.findUniqueOrThrow({ where: { id: identity.id }, include: { preferences: true } });
  if(profile.deletionStartedAt)throw new RequestError("Account deletion is in progress. This account is no longer available for changes.",410);
  return profile;
}
export async function requireProfile(completed = false) {
  const profile = await ensureProfile(await requireUser());
  if (completed && !profile.onboardedAt) redirect("/onboarding");
  return profile;
}
export async function destinationFor(identity: User) {
  return accountDestination(!!(await ensureProfile(identity)).onboardedAt);
}
