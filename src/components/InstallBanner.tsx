"use client";

import { Download, Share, X } from "lucide-react";
import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "kajzajest_install_dismissed_until";

export function InstallBanner() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isIosHint, setIsIosHint] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      Boolean((window.navigator as any).standalone);
    if (isStandalone) return;

    const until = Number(window.localStorage.getItem(DISMISS_KEY) || "0");
    if (Date.now() < until) return;

    const ua = window.navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|Chrome/i.test(ua);

    if (isIos && isSafari) {
      setIsIosHint(true);
      setDismissed(false);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setDismissed(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  if (dismissed || (!deferredPrompt && !isIosHint)) return null;

  function dismiss() {
    setDismissed(true);
    window.localStorage.setItem(
      DISMISS_KEY,
      String(Date.now() + 14 * 86_400_000)
    );
  }

  async function installNow() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
      setDismissed(true);
    }
  }

  return (
    <div className="surface-card flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-white">Instaliraj Kajzajest na ekran</p>
        {isIosHint ? (
          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-zinc-400">
            Tapni <Share className="inline h-3 w-3" /> Dijeli → Dodaj na početni zaslon
          </p>
        ) : (
          <p className="mt-0.5 text-[11px] text-zinc-400">
            Brzo otvaranje jednim tapom kao prava aplikacija.
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {deferredPrompt && (
          <button
            type="button"
            onClick={installNow}
            className="accent-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5" />
            Instaliraj
          </button>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label="Zatvori"
          className="rounded-lg p-1 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-300"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
