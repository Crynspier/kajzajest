"use client";

import {
  Bug,
  Code2,
  ExternalLink,
  GitCompareArrows,
  Mail,
  MapPin,
  Shield,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";

const GITHUB_REPO = "https://github.com/Crynspier/kajzajest";
const GITHUB_ISSUES = "https://github.com/Crynspier/kajzajest/issues";
const GITHUB_PROFILE = "https://github.com/Crynspier";
const CONTACT_EMAIL = "leon.zjakic@gmail.com";
const SCVZ_MENU_URL = "https://www.scvz.unizg.hr/jelovnik-varazdin/";

export default function InfoPage() {
  return (
    <main className="flex flex-1 flex-col gap-4 px-4 pt-4">
      {/* Brand header */}
      <section className="surface-card flex items-center gap-3.5 p-4">
        <BrandLogo className="h-12 w-12 shrink-0" />
        <div className="min-w-0">
          <h1 className="text-base font-semibold tracking-tight text-white">
            Kajzajest
          </h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            Gužva uživo, status narudžbi i stvarna ponuda Studentskog restorana Varaždin.
          </p>
        </div>
      </section>

      {/* Author & Contact */}
      <section className="surface-card space-y-3 p-4">
        <div className="flex items-center gap-2">
          <UserRound className="h-4 w-4 accent-text" />
          <h2 className="text-sm font-semibold text-white">Autor i kontakt</h2>
        </div>

        <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.06] bg-[#0D0D10] px-3.5 text-xs">
          <div className="flex items-center justify-between py-2.5">
            <span className="text-zinc-400">Izradio</span>
            <a
              href={GITHUB_PROFILE}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-white hover:underline"
            >
              Leon Zjakić (@Crynspier)
              <ExternalLink className="h-3 w-3 text-zinc-500" />
            </a>
          </div>

          <div className="flex items-center justify-between py-2.5">
            <span className="text-zinc-400">Kontakt email</span>
            <a
              href={`mailto:${CONTACT_EMAIL}?subject=Kajzajest%20-%20upit`}
              className="accent-text inline-flex items-center gap-1 font-mono text-[11px] hover:underline"
            >
              <Mail className="h-3 w-3" />
              {CONTACT_EMAIL}
            </a>
          </div>
        </div>
      </section>

      {/* Source code & Feedback */}
      <section className="surface-card space-y-2.5 p-4">
        <div className="flex items-center gap-2">
          <Code2 className="h-4 w-4 accent-text" />
          <h2 className="text-sm font-semibold text-white">Izvorni kod i prijedlozi</h2>
        </div>
        <p className="text-xs text-zinc-400">
          Projekt je otvorenog koda — slobodno baci oko, prijavi grešku ili predloži novu funkcionalnost.
        </p>

        <div className="grid grid-cols-1 gap-2 pt-0.5 sm:grid-cols-2">
          <a
            href={GITHUB_REPO}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between rounded-xl border border-white/10 bg-[#141418] px-3.5 py-2.5 text-xs font-medium text-zinc-100 transition hover:border-white/20 hover:bg-[#1B1B22]"
          >
            <span className="inline-flex items-center gap-2">
              <Code2 className="h-4 w-4 accent-text" />
              GitHub repozitorij
            </span>
            <ExternalLink className="h-3.5 w-3.5 text-zinc-500" />
          </a>

          <a
            href={GITHUB_ISSUES}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between rounded-xl border border-white/10 bg-[#141418] px-3.5 py-2.5 text-xs font-medium text-zinc-100 transition hover:border-white/20 hover:bg-[#1B1B22]"
          >
            <span className="inline-flex items-center gap-2">
              <Bug className="h-4 w-4 text-amber-400" />
              Prijavi bug / ideju
            </span>
            <ExternalLink className="h-3.5 w-3.5 text-zinc-500" />
          </a>
        </div>
      </section>

      {/* How it works (concise transparency) */}
      <section className="surface-card space-y-3 p-4">
        <h2 className="text-sm font-semibold text-white">Kako Kajzajest radi</h2>

        <div className="space-y-2.5 text-xs text-zinc-400">
          <div className="flex items-start gap-2.5">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 accent-text" />
            <p>
              <span className="font-medium text-zinc-200">2-zonska GPS provjera:</span>{" "}
              Prijave iz same menze (≤ 140 m) nose punu težinu, a iz kruga studentskog doma (140–380 m) meku težinu. Lokacija se ne prikazuje javno.
            </p>
          </div>

          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 accent-text" />
            <p>
              <span className="font-medium text-zinc-200">Zaštita od lažnih prijava:</span>{" "}
              Gužva se računa težinskim medijanom, a jelo se označava kao nestalo tek kad to potvrdi najmanje 5 različitih osoba.
            </p>
          </div>

          <div className="flex items-start gap-2.5">
            <GitCompareArrows className="mt-0.5 h-4 w-4 shrink-0 accent-text" />
            <p>
              <span className="font-medium text-zinc-200">Službeni jelovnik i izmjene:</span>{" "}
              Tjedni jelovnik automatski se preuzima sa{" "}
              <a
                href={SCVZ_MENU_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="accent-text underline"
              >
                SCVZ stranice
              </a>{" "}
              i automatski bilježi naknadne promjene tijekom tjedna.
            </p>
          </div>
        </div>
      </section>

      {/* Disclaimer & Privacy link */}
      <footer className="space-y-2 px-1 pb-2 text-center text-[11px] leading-relaxed text-zinc-500">
        <p>
          Kajzajest je nezavisni studentski projekt i nije službeno povezan sa Studentskim centrom u Varaždinu (SCVZ). Podaci o gužvi i dostupnosti temelje se na prijavama studenata.
        </p>
        <p>
          <Link
            href="/privatnost"
            className="inline-flex items-center gap-1 text-zinc-400 underline hover:text-white"
          >
            <Shield className="h-3 w-3" />
            Politika privatnosti
          </Link>
        </p>
      </footer>
    </main>
  );
}
