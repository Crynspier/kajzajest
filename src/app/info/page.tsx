"use client";

import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";
import { BrandGitHub, IconArrowUpRight } from "@/components/Icons";

const GITHUB_REPO = "https://github.com/Crynspier/kajzajest";
const GITHUB_ISSUES = "https://github.com/Crynspier/kajzajest/issues";
const GITHUB_PROFILE = "https://github.com/Crynspier";
const CONTACT_EMAIL = "leon.zjakic@gmail.com";
const SCVZ_MENU_URL = "https://www.scvz.unizg.hr/jelovnik-varazdin/";

export default function InfoPage() {
  return (
    <main className="flex flex-1 flex-col gap-6 px-4 pt-4 md:px-6 md:pt-7">
      {/* Clean brand introduction */}
      <header className="flex items-start gap-4">
        <BrandLogo className="h-12 w-12 shrink-0" />
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-[var(--fg)]">
            Kajzajest
          </h1>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-[var(--fg-muted)]">
            Stanje redova uživo, status narudžbi i stvarna dnevna ponuda Studentskog restorana Varaždin na temelju prijava studenata.
          </p>
        </div>
      </header>

      {/* Hairline engineering ledger (No-Boxes-in-Boxes) */}
      <section className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
        <div className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-[140px_1fr] sm:gap-4">
          <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
            Lokacija
          </span>
          <span className="text-sm text-[var(--fg)]">
            Studentski restoran Varaždin, Julija Merlića 9
          </span>
        </div>

        <div className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-[140px_1fr] sm:gap-4">
          <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
            GPS provjera
          </span>
          <span className="text-sm leading-relaxed text-[var(--fg-muted)]">
            Prijave iz same menze (≤ 140 m) nose punu težinu, a iz kruga studentskog doma (140–380 m) meku težinu. Lokacija se ne prikazuje javno.
          </span>
        </div>

        <div className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-[140px_1fr] sm:gap-4">
          <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
            Pouzdanost
          </span>
          <span className="text-sm leading-relaxed text-[var(--fg-muted)]">
            Gužva se računa težinskim medijanom, jelo izvan menija postaje potvrđeno nakon 3 studenta, a označava se kao nestalo kad potvrdi najmanje 5 različitih osoba.
          </span>
        </div>

        <div className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-[140px_1fr] sm:gap-4">
          <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
            Službeni meni
          </span>
          <span className="text-sm leading-relaxed text-[var(--fg-muted)]">
            Tjedni jelovnik automatski se preuzima sa{" "}
            <a
              href={SCVZ_MENU_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--brand-fg)] underline underline-offset-2"
            >
              SCVZ stranice
            </a>{" "}
            i bilježi naknadne izmjene tijekom tjedna.
          </span>
        </div>

        <div className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-[140px_1fr] sm:gap-4">
          <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
            Izradio
          </span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <a
              href={GITHUB_PROFILE}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold text-[var(--fg)] hover:text-[var(--brand-fg)]"
            >
              <span>Leon Zjakić (@Crynspier)</span>
              <IconArrowUpRight className="h-3.5 w-3.5 text-[var(--fg-subtle)]" />
            </a>
            <a
              href={`mailto:${CONTACT_EMAIL}?subject=Kajzajest%20-%20upit`}
              className="font-mono-num text-xs text-[var(--brand-fg)] hover:underline"
            >
              {CONTACT_EMAIL}
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-[140px_1fr] sm:gap-4">
          <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
            Izvorni kod
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={GITHUB_REPO}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-1.5 font-mono-num text-xs text-[var(--fg)] transition hover:border-[var(--brand-border)] hover:text-[var(--brand-fg)]"
            >
              <BrandGitHub className="h-3.5 w-3.5" />
              <span>GitHub repozitorij</span>
              <IconArrowUpRight className="h-3 w-3 text-[var(--fg-subtle)]" />
            </a>
            <a
              href={GITHUB_ISSUES}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-3.5 py-1.5 font-mono-num text-xs text-[var(--fg-muted)] transition hover:border-[var(--brand-border)] hover:text-[var(--fg)]"
            >
              <span>Prijavi grešku ili ideju</span>
              <IconArrowUpRight className="h-3 w-3 text-[var(--fg-subtle)]" />
            </a>
          </div>
        </div>
      </section>

      {/* Footer disclaimer & privacy */}
      <footer className="flex flex-col gap-2 pb-2 text-xs leading-relaxed text-[var(--fg-subtle)] sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-xl">
          Kajzajest je nezavisni studentski projekt i nije službeno povezan sa Studentskim centrom u Varaždinu (SCVZ).
        </p>
        <Link
          href="/privatnost"
          className="shrink-0 font-mono-num text-xs text-[var(--fg-muted)] underline underline-offset-4 hover:text-[var(--fg)]"
        >
          Politika privatnosti
        </Link>
      </footer>
    </main>
  );
}
