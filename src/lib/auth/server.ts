import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAuthConfig } from "./config";
import { cache } from "react";

export async function createAuthClient(writable = false) {
  const config = getAuthConfig();
  if (!config) return null;
  const cookieStore = await cookies();
  return createServerClient(config.url, config.key, {
    cookieOptions: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" },
    cookies: {
      getAll: () => cookieStore.getAll(),
      // Proxy refreshes cookies for Server Components; handlers explicitly opt in to writes.
      setAll: (values) => {
        if (!writable) return;
        for (const { name, value, options } of values) cookieStore.set(name, value, options);
      },
    },
  });
}

export async function requireUser() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}

export const currentUser = cache(async function currentUser() {
  const client = await createAuthClient();
  if (!client) return null;
  try {
    const { data, error } = await client.auth.getUser();
    return !error && data.user && data.user.email_confirmed_at ? data.user : null;
  } catch { return null; }
});
