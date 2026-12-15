import type { Metadata } from "next";
import { InstallPanel } from "@/components/pwa/install-panel";

export const metadata: Metadata = { title: "Install PISO", description: "Add PISO to your home screen on supported devices. Learn how connectivity and offline privacy work.", alternates: { canonical: "/install" } };
export default function InstallPage() {
  return <div className="container install-page"><header className="page-hero"><p className="eyebrow">PISO, within reach</p><h1>Your money space.<br />One tap away.</h1><p>The same PISO experience, with a place on your home screen.</p></header><InstallPanel /></div>;
}
