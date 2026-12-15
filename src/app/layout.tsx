import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { PwaProvider } from "@/components/pwa/pwa-provider";
import { themeBootstrap } from "@/lib/theme";
import "./globals.css";
import "./polish.css";
import "./home.css";

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: [{ media: "(prefers-color-scheme: light)", color: "#dcebd8" }, { media: "(prefers-color-scheme: dark)", color: "#10251c" }], colorScheme: "light dark" };

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  title: { default: "PISO — Every peso has a purpose.", template: "%s · PISO" },
  description: "A clearer picture of your everyday money. Track wallets, spending, bills, budgets, and savings with PISO, built for life in the Philippines.",
  applicationName: "PISO",
  appleWebApp: { capable: true, title: "PISO", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icons/piso-192.png", sizes: "192x192", type: "image/png" }], apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }] },
  openGraph: { type: "website", locale: "en_PH", siteName: "PISO", title: "PISO — Every peso has a purpose.", description: "Your everyday money, with a little more clarity.", images: [{ url: "/icons/piso-512.png", width: 512, height: 512, alt: "PISO" }] },
  twitter: { card: "summary", title: "PISO — Every peso has a purpose.", description: "Your everyday money, with a little more clarity.", images: ["/icons/piso-512.png"] },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: themeBootstrap }} /></head><body><ThemeProvider><a className="skip-link" href="#main">Skip to content</a><PwaProvider>{children}</PwaProvider></ThemeProvider></body></html>;
}
