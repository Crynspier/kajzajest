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
    <header className="nav-top" data-nosnippet>
      <div className="nav-top-inner">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandLogo className="h-8 w-8 shrink-0" />
          <span className="font-display text-lg font-bold text-[var(--fg)]">
            Kajzajest
          </span>
        </Link>

        <nav aria-label="Glavna navigacija">
          <ul className="flex items-center gap-1">
            {NAV_ITEMS.map(({ href, label }) => {
              const active =
                href === "/"
                  ? pathname === "/"
                  : pathname === href || pathname.startsWith(`${href}/`);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    className={`nav-pill inline-block font-mono-num ${active ? "accent-pill" : ""}`}
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <button
          type="button"
          onClick={toggleDayNight}
          aria-label={isLight ? "Prebaci na tamnu temu" : "Prebaci na dnevnu temu"}
          title={isLight ? "Topli ugljen (tamno)" : "Dnevni papir (svijetlo)"}
          className="btn-pill btn-pill-muted font-mono-num text-[11px]"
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
    <nav aria-label="Mobilna navigacija" className="nav-bottom" data-nosnippet>
      <ul className="nav-bottom-grid">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/"
              ? pathname === "/"
              : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link
                href={href}
                className={`nav-tab ${active ? "nav-tab-active" : ""}`}
              >
                <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 1.85 : 1.5} />
                <span>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
