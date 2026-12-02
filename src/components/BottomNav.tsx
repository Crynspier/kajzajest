"use client";

import { Activity, Info, Trophy, User, UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/", label: "Uživo", icon: Activity },
  { href: "/meni", label: "Meni", icon: UtensilsCrossed },
  { href: "/ljestvica", label: "Ljestvica", icon: Trophy },
  { href: "/profil", label: "Profil", icon: User },
  { href: "/info", label: "Info", icon: Info },
] as const;

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Glavna navigacija"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-[#09090B]/92 backdrop-blur-md pb-safe"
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
              className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition-colors ${
                active
                  ? "text-white"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <span
                className={`flex h-7 w-10 items-center justify-center rounded-full transition-colors ${
                  active ? "accent-pill border-transparent" : "bg-transparent"
                }`}
              >
                <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.2 : 1.8} />
              </span>
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
