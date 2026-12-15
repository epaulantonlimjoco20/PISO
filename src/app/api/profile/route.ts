import { enforceRateLimit } from "@/lib/security/rate-limit";
import { currentUser } from "@/lib/auth/server";
import { ensureProfile } from "@/lib/auth/profile";
import { getDb } from "@/lib/db";
import { validateProfile } from "@/features/account/validation";
import { failure, json, readMutation, RequestError } from "@/lib/http";
import type { Theme } from "@/generated/prisma/client";

export async function POST(request: Request) {
  try {
    const identity = await currentUser();
    if (!identity) throw new RequestError("Your session expired. Log in again.", 401);
    const input = await readMutation(request);
    const fields = validateProfile(input);
    if (Object.keys(fields).length) throw new RequestError("Please check the highlighted preferences.", 400, fields);
    await ensureProfile(identity);
    await enforceRateLimit("account:write",identity.id,120,60);
    await getDb().$transaction(async tx => {
      await tx.user.update({ where: { id: identity.id }, data: { displayName: (input.displayName as string).trim() } });
      await tx.userPreferences.update({ where: { userId: identity.id }, data: { currency: "PHP", language: "en", timezone: input.timezone as string, theme: input.theme as Theme, hideBalances: input.hideBalances as boolean, ...(input.updateNotifications === false ? {} : { billNotifications: input.notificationsEnabled as boolean, budgetNotifications: input.notificationsEnabled as boolean, milestoneNotifications: input.notificationsEnabled as boolean }) } });
    });
    return json({ message: "Your profile and preferences are saved." });
  } catch (error) { return failure(error); }
}

// Display-only partial update: never overwrite unrelated profile/notification preferences.
export async function PATCH(request: Request) {
  try {
    const identity = await currentUser();
    if (!identity) throw new RequestError("Your session expired. Log in again.", 401);
    const input = await readMutation(request);
    if (typeof input.hideBalances !== "boolean") throw new RequestError("Choose a valid balance privacy preference.", 400);
    await ensureProfile(identity);
    await enforceRateLimit("account:write",identity.id,120,60);
    await getDb().$transaction(async tx => {
      await tx.userPreferences.update({ where: { userId: identity.id }, data: { hideBalances: input.hideBalances as boolean } });
    });
    return json({ message: "Balance privacy updated." });
  } catch (error) { return failure(error); }
}
