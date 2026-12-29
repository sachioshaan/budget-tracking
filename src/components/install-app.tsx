"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useT } from "@/components/i18n-provider";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** "Install app" button where the browser offers it, and a hint for iPhone, where it is done by hand. */
export function InstallApp() {
  const tr = useT();
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [justInstalled, setJustInstalled] = useState(false);
  // Browser facts: false while rendering on the server, real values in the browser.
  const standalone = useSyncExternalStore(() => () => {}, () => window.matchMedia("(display-mode: standalone)").matches, () => false);
  const ios = useSyncExternalStore(() => () => {}, () => /iphone|ipad|ipod/i.test(navigator.userAgent), () => false);
  const installed = standalone || justInstalled;

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as InstallEvent); };
    const onInstalled = () => { setJustInstalled(true); setEvt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  if (installed) return <p className="text-sm text-zinc-500">{tr("The app is installed on this device.")}</p>;
  if (evt) {
    return (
      <button className="rounded-md bg-zinc-900 px-3 py-2 text-sm text-white dark:bg-white dark:text-zinc-900"
        onClick={async () => { await evt.prompt(); await evt.userChoice; setEvt(null); }}>
        {tr("Install app on this device")}</button>
    );
  }
  if (ios) return <p className="text-sm text-zinc-500">{tr("On iPhone: tap the Share button, then “Add to Home Screen”.")}</p>;
  return <p className="text-sm text-zinc-500">{tr("To install, use your browser menu and choose “Install app” or “Add to Home screen”.")}</p>;
}
