import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async redirects() {
    return ["dashboard", "transactions", "wallets", "budgets", "savings", "bills", "affordability", "insights", "settings"].map(section => ({ source: `/${section}/:path*`, destination: section === "dashboard" ? "/app/:path*" : `/app/${section}/:path*`, permanent: false }));
  },
  async headers() {
    return [{
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ...(process.env.NODE_ENV==="production"?[
          {key:"Strict-Transport-Security",value:"max-age=31536000"},
          {key:"Content-Security-Policy",value:"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"},
        ]:[]),
      ],
    }, {
      source: "/sw.js",
      headers: [
        { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        { key: "Service-Worker-Allowed", value: "/" },
        { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'; connect-src 'self'" },
      ],
    }, {
      source: "/offline.html",
      headers: [{ key: "Cache-Control", value: "no-cache" }],
    },...["app","account","api","auth","onboarding","preview","login","signup","register","forgot-password","reset-password","verify-email","dashboard","transactions","wallets","budgets","savings","bills","affordability","insights","settings"].map(path=>({source:`/${path}/:path*`,headers:[{key:"X-Robots-Tag",value:"noindex, noarchive, nosnippet"}]}))];
  },
};
export default nextConfig;
