import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "PISO — Every peso has a purpose",
    short_name: "PISO",
    description: "Your wallets, everyday spending, bills, and savings in one clear picture.",
    lang: "en-PH",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#f7f8f4",
    theme_color: "#102c25",
    prefer_related_applications: false,
    icons: [
      { src: "/icons/piso-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/piso-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/piso-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
