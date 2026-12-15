import "server-only";
import { createHash } from "node:crypto";
import { getDb } from "@/lib/db";
import { RequestError } from "@/lib/http";

export async function enforceCooldown(action: string, email: string) {
  const key = createHash("sha256").update(`${action}:${email.trim().toLowerCase()}`).digest("hex");
  // PostgreSQL conflict predicate provides a shared atomic cooldown across server instances.
  const claimed = await getDb().$queryRaw<Array<{ key: string }>>`
    INSERT INTO auth_throttles (key, "availableAt") VALUES (${key}, NOW() + INTERVAL '60 seconds')
    ON CONFLICT (key) DO UPDATE SET "availableAt" = NOW() + INTERVAL '60 seconds'
    WHERE auth_throttles."availableAt" <= NOW() RETURNING key
  `;
  if (!claimed.length) throw new RequestError("Please wait a minute before trying again.", 429);
}
