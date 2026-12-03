"use client";

import { useEffect, useState } from "react";
import { IconDownload, IconShare, IconX } from "@/components/Icons";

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
    return () =>
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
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
    <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs">
      <div className="min-w-0 flex-1">
        <p className="font-display font-bold text-[var(--fg)]">
          Dodaj Kajzajest na početni zaslon
        </p>
        {isIosHint ? (
          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--fg-muted)]">
            Tapni <IconShare className="inline h-3 w-3" /> Dijeli → Dodaj na početni zaslon
          </p>
        ) : (
          <p className="mt-0.5 text-[11px] text-[var(--fg-muted)]">
            Otvara se jednim dodirom kao nativna aplikacija.
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {deferredPrompt && (
          <button
            type="button"
            onClick={installNow}
            className="accent-btn inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono-num text-[11px]"
          >
            <IconDownload className="h-3 w-3" />
            <span>Instaliraj</span>
          </button>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label="Zatvori"
          className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--fg-subtle)] hover:text-[var(--fg)]"
        >
          <IconX className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
