import type { MetadataRoute } from "next";
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  return ["", "/features", "/how-it-works", "/about", "/faq", "/install", "/privacy", "/terms", "/contact"].map(path => ({ url: `${origin}${path}`, changeFrequency: "monthly", priority: path === "" ? 1 : 0.5 }));
}
