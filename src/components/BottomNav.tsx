"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useApp } from "@/components/AppProvider";
import { BrandLogo } from "@/components/BrandLogo";
import {
  IconBars,
  IconInfoCircle,
  IconMenuBoard,
  IconMoon,
  IconPerson,
  IconPulse,
  IconSun,
} from "@/components/Icons";
import { SURFACE_TONES } from "@/lib/themes";

const NAV_ITEMS = [
  { href: "/", label: "Uživo", icon: IconPulse },
  { href: "/meni", label: "Meni", icon: IconMenuBoard },
  { href: "/ljestvica", label: "Ljestvica", icon: IconBars },
  { href: "/profil", label: "Profil", icon: IconPerson },
  { href: "/info", label: "Info", icon: IconInfoCircle },
] as const;

export function DesktopTopNav() {
  const pathname = usePathname();
  const { themePrefs, updateThemePrefs } = useApp();
  const isLight = SURFACE_TONES[themePrefs.surfaceTone]?.mode === "light";

  function toggleDayNight() {
    updateThemePrefs({
      ...themePrefs,
      surfaceTone: isLight ? "charcoal" : "paper",
    });
  }

  return (
    <header className="sticky top-0 z-40 hidden border-b border-[var(--border)] bg-[var(--bg)]/92 backdrop-blur-md md:block">
      <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-4 px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandLogo className="h-8 w-8 shrink-0" />
          <span className="font-display text-lg font-bold text-[var(--fg)]">
            Kajzajest
          </span>
        </Link>

        <nav aria-label="Glavna navigacija" className="flex items-center gap-1">
          {NAV_ITEMS.map(({ href, label }) => {
            const active =
              href === "/"
                ? pathname === "/"
                : pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={`rounded-full px-3.5 py-1.5 font-mono-num text-xs transition-colors ${
                  active
                    ? "accent-pill"
                    : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                }`}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={toggleDayNight}
          aria-label={isLight ? "Prebaci na tamnu temu" : "Prebaci na dnevnu temu"}
          title={isLight ? "Topli ugljen (tamno)" : "Dnevni papir (svijetlo)"}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-3 font-mono-num text-[11px] text-[var(--fg-muted)] transition hover:border-[var(--brand-border)] hover:text-[var(--fg)]"
        >
          {isLight ? (
            <IconMoon className="h-3.5 w-3.5" />
          ) : (
            <IconSun className="h-3.5 w-3.5" />
          )}
          <span>{isLight ? "Tamno" : "Svijetlo"}</span>
        </button>
      </div>
    </header>
  );
}

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Mobilna navigacija"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur-md pb-safe md:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5 px-1.5 pt-1.5">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/"
              ? pathname === "/"
              : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={`flex flex-col items-center justify-center gap-1 py-1.5 text-[11px] transition-colors ${
                active
                  ? "font-bold text-[var(--brand-fg)]"
                  : "text-[var(--fg-subtle)] hover:text-[var(--fg-muted)]"
              }`}
            >
              <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 1.85 : 1.5} />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
