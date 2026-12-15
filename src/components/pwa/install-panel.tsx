"use client";

import { Download, Check } from "lucide-react";
import { usePwa } from "./pwa-provider";
import { Button } from "@/components/ui/button";

export function InstallPanel() {
  const { prompt, installed, install, installing, workerError } = usePwa();
  return <section className="card install-panel" aria-labelledby="install-heading">
    <span className="feature-icon" aria-hidden="true">{installed ? <Check /> : <Download />}</span>
    <h2 id="install-heading">{installed ? "PISO is running as an app." : "A home for your everyday money."}</h2>
    <p className="muted">Add PISO to your home screen for a dedicated window and a quick way back to your account.</p>
    {!installed && prompt && <Button onClick={install} disabled={installing}>{installing ? "Opening installation…" : "Install PISO"}<Download size={17} aria-hidden="true" /></Button>}
    {!installed && <div className="install-instructions"><h3>On iPhone or iPad</h3><p>Open PISO in Safari, choose Share, then Add to Home Screen. Menu wording can vary by device.</p><h3>On Android or desktop</h3><p>Open your browser menu and look for Install app or Add to home screen. If installation is unavailable, you can continue using PISO in your browser.</p></div>}
    <p className="notice">Your financial records require an internet connection. The offline screen contains no balances or transactions. Changes are never queued offline.</p>
    {workerError && <p className="form-error" role="status">The offline screen could not be prepared. You can keep using PISO online; reload when your connection is stable to try again.</p>}
  </section>;
}
