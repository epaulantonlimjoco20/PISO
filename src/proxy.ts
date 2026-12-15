import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getAuthConfig } from "@/lib/auth/config";
import { isProtectedPath } from "@/lib/auth/validation";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const config = getAuthConfig();
  let authenticated = false;
  if (config) {
    const client = createServerClient(config.url, config.key, {
      cookieOptions: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(values) {
          values.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          values.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    try {
      const { data, error } = await client.auth.getClaims();
      authenticated = !error && !!data?.claims?.sub;
    } catch { /* Independent server guards reject an unavailable or expired session. */ }
  }
  if (isProtectedPath(request.nextUrl.pathname) && !authenticated) {
    const login = NextResponse.redirect(new URL("/login", request.url));
    response.cookies.getAll().forEach(cookie => login.cookies.set(cookie));
    response = login;
  }
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("Pragma", "no-cache");
  return response;
}

export const config = {
  matcher: ["/app/:path*", "/account/:path*", "/onboarding/:path*", "/auth/:path*", "/api/:path*", "/login", "/signup", "/register", "/forgot-password", "/reset-password", "/verify-email", "/dashboard/:path*", "/transactions/:path*", "/wallets/:path*", "/budgets/:path*", "/savings/:path*", "/bills/:path*", "/affordability/:path*", "/insights/:path*", "/settings/:path*"],
};
