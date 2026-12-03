"use client";

import {
  AlertCircle,
  ArrowRight,
  Clock,
  MapPin,
  Palette,
  RefreshCw,
  Share2,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { BrandLogo } from "@/components/BrandLogo";
import { CrowdCard } from "@/components/CrowdCard";
import { DishRow } from "@/components/DishRow";
import { InstallBanner } from "@/components/InstallBanner";
import { ThemePicker } from "@/components/ThemePicker";
import { LINE_2_MODES, QUEUE_STAGES, type QueueStage } from "@/lib/constants";

function formatCountdown(mins: number | null): string {
  if (mins === null) return "";
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h} h ${m} min` : `${h} h`;
}

export default function HomePage() {
  const {
    live,
    refreshLive,
    checkInNow,
    devSimulateGps,
    setDevSimulateGps,
    canDevSimulate,
    toast,
  } = useApp();
  const [refreshing, setRefreshing] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [showThemeDrawer, setShowThemeDrawer] = useState(false);

  const schedule = live.schedule;
  const line1 = live.lines.line_1;
  const line2 = live.lines.line_2;

  const pultEntries = live.entries.filter(
    (e) =>
      e.dish &&
      ["dessert", "fruit", "bakery"].includes(e.dish.category) &&
      e.availability_status !== "unconfirmed"
  );

  const activeMealEntries = live.entries
    .filter((e) => {
      if (!schedule) return true;
      if (schedule.defaultMealTab === "orders") return e.meal_period === "orders";
      return e.meal_period === schedule.defaultMealTab;
    })
    .slice(0, 5);

  async function handleShare() {
    const l1Stage = (line1?.current_stage ?? 1) as QueueStage;
    const l1Meta = QUEUE_STAGES[l1Stage];
    const l2Mode = line2?.line_2_mode ?? "closed";
    const soldOut = live.entries
      .filter((e) => e.availability_status === "sold_out" && e.dish)
      .map((e) => e.dish!.name);
    const extras = pultEntries
      .filter((e) => e.availability_status === "available" && e.dish)
      .map((e) => e.dish!.name)
      .slice(0, 4);

    const lines = [
      `Kajzajest • Menza VŽ (${schedule?.zagrebTime ?? "sada"}):`,
      `• Red 1: ${l1Meta.label} (${l1Meta.waitText})`,
      `• Red 2: ${LINE_2_MODES[l2Mode].label}`,
      extras.length > 0 ? `• Na pultu: ${extras.join(", ")}` : null,
      soldOut.length > 0 ? `• Nestalo: ${soldOut.join(", ")}` : null,
      typeof window !== "undefined" ? window.location.origin : "",
    ].filter(Boolean);

    const text = lines.join("\n");
    try {
      if (navigator.share) {
        await navigator.share({ title: "Kajzajest", text });
      } else {
        await navigator.clipboard.writeText(text);
        toast("Sažetak kopiran za WhatsApp / Discord!", "success");
      }
    } catch {
      // User dismissed share sheet
    }
  }

  async function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    await refreshLive({ includeMe: false, force: false });
    window.setTimeout(() => setRefreshing(false), 600);
  }

  return (
    <main className="flex flex-1 flex-col gap-4 px-4 pt-4">
      {/* Top Header */}
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <BrandLogo className="h-9 w-9 shrink-0" />
          <div>
            <h1 className="text-base font-semibold tracking-tight text-white">
              Kajzajest
            </h1>
            <p className="text-[11px] text-zinc-500">
              Menza Varaždin • Julija Merlića 9
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowThemeDrawer((v) => !v)}
            aria-label="Boje i tema"
            className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
              showThemeDrawer
                ? "accent-pill"
                : "border-white/[0.08] bg-[#111114] text-zinc-300 hover:bg-[#1A1A20]"
            }`}
          >
            <Palette className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleRefresh}
            aria-label="Osvježi"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-[#111114] text-zinc-300 transition hover:bg-[#1A1A20]"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={handleShare}
            aria-label="Podijeli stanje"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#111114] px-3 text-xs font-medium text-zinc-200 transition hover:bg-[#1A1A20]"
          >
            <Share2 className="h-3.5 w-3.5" />
            Podijeli
          </button>
        </div>
      </header>

      {showThemeDrawer && <ThemePicker />}

      <InstallBanner />

      {/* Setup notice if migrations or service key are not configured yet */}
      {(live.needsMigration || !live.serviceConfigured) && !live.loading && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div className="space-y-1">
              <p className="font-semibold">Završetak Supabase povezivanja</p>
              {live.needsMigration && (
                <p className="text-amber-200/80">
                  Pokreni SQL migracije iz <code className="font-mono">supabase/migrations/</code> u Supabase SQL Editoru.
                </p>
              )}
              {!live.serviceConfigured && (
                <p className="text-amber-200/80">
                  Dodaj <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> u <code className="font-mono">.env.local</code> kako bi prijave gužve i glasovi radili.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Local-only Dev GPS Simulator toggle */}
      {canDevSimulate && (
        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#121216] px-3 py-2 text-xs">
          <span className="flex items-center gap-1.5 text-zinc-400">
            <MapPin className="h-3.5 w-3.5 accent-text" />
            Dev način: simuliraj GPS u menzi
          </span>
          <button
            type="button"
            onClick={() => setDevSimulateGps(!devSimulateGps)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
              devSimulateGps
                ? "accent-pill"
                : "border border-white/10 bg-white/[0.06] text-zinc-400"
            }`}
          >
            {devSimulateGps ? "UKLJUČENO" : "ISKLJUČENO"}
          </button>
        </div>
      )}

      {/* Live Schedule Status Strip (Continuous Meal + Orders Overlay) */}
      {schedule && (
        <div className="surface-card space-y-2.5 px-4 py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${
                    schedule.isOpen ? "bg-emerald-400" : "bg-zinc-600"
                  }`}
                />
                <span className="text-sm font-semibold text-white">
                  {schedule.activeWindow
                    ? schedule.activeWindow.label
                    : schedule.isOpen
                      ? "Otvoreno"
                      : "Zatvoreno"}
                </span>
                {schedule.activeWindow && (
                  <span className="font-mono-num text-xs text-zinc-400">
                    {schedule.activeWindow.start}–{schedule.activeWindow.end}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                {schedule.activeWindow && schedule.minutesUntilCurrentEnds !== null ? (
                  <>
                    Još{" "}
                    <span className="font-mono-num">
                      {formatCountdown(schedule.minutesUntilCurrentEnds)}
                    </span>
                    {schedule.nextWindow
                      ? ` • Idući obrok: ${schedule.nextWindow.label} (${schedule.nextWindow.start})`
                      : ` • Zatvara u ${schedule.closeTime}`}
                  </>
                ) : schedule.nextWindow && schedule.minutesUntilNext !== null ? (
                  <>
                    Otvara se za{" "}
                    <span className="font-mono-num">
                      {formatCountdown(schedule.minutesUntilNext)}
                    </span>{" "}
                    ({schedule.nextWindow.label} u {schedule.nextWindow.start})
                  </>
                ) : (
                  <>
                    Radno vrijeme danas:{" "}
                    <span className="font-mono-num">
                      {schedule.openTime} – {schedule.closeTime}
                    </span>
                  </>
                )}
              </p>
            </div>
            <span className="shrink-0 font-mono-num text-xs text-zinc-400">
              <Clock className="mr-1 inline h-3 w-3" />
              {schedule.zagrebTime}
            </span>
          </div>

          {/* Orders availability pill */}
          {schedule.isOpen && (
            <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2 text-[11px]">
              {schedule.orders.active && schedule.orders.current ? (
                <>
                  <span className="accent-pill inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-medium">
                    <span className="accent-bg h-1.5 w-1.5 rounded-full" />
                    Narudžbe moguće (pizza i dr.)
                  </span>
                  <span className="font-mono-num text-zinc-300">
                    do {schedule.orders.current.end} (još{" "}
                    {formatCountdown(schedule.orders.minutesUntilEnd)})
                  </span>
                </>
              ) : schedule.orders.next ? (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2 py-0.5 text-zinc-400">
                    Narudžbe trenutno nisu aktivne
                  </span>
                  <span className="font-mono-num text-zinc-400">
                    od {schedule.orders.next.start}–{schedule.orders.next.end} (za{" "}
                    {formatCountdown(schedule.orders.minutesUntilNext)})
                  </span>
                </>
              ) : (
                <span className="text-zinc-500">
                  Narudžbe za danas su završene (zadnji termin bio do 21:00).
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Proactive GPS Check-in strip */}
      {live.checkIn.active ? (
        <div className="accent-pill flex items-center justify-between rounded-xl px-3.5 py-2 text-xs">
          <span className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5" />
            Check-in aktivan ({live.checkIn.zone === "menza" ? "U menzi" : "Zona doma"}) — prijave i ocjene otključane
          </span>
        </div>
      ) : (
        <div className="surface-card flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
          <span className="flex items-center gap-1.5 text-zinc-400">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
            U menzi si ili u domu?
          </span>
          <button
            type="button"
            disabled={checkingIn}
            onClick={async () => {
              setCheckingIn(true);
              await checkInNow();
              setCheckingIn(false);
            }}
            className="accent-pill shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium disabled:opacity-50"
          >
            {checkingIn ? "Provjeravam..." : "Potvrdi GPS"}
          </button>
        </div>
      )}

      {/* Crowd Cards: Red 1 + Red 2 */}
      <div className="space-y-3">
        <CrowdCard lineCode="line_1" state={line1} />
        <CrowdCard lineCode="line_2" state={line2} />
      </div>

      {/* Danas na pultu quick summary */}
      <section className="surface-card p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 accent-text" />
            <h2 className="text-sm font-semibold text-white">Danas na pultu</h2>
          </div>
          <Link
            href="/meni#pult"
            className="accent-text inline-flex items-center gap-1 text-xs font-medium hover:underline"
          >
            Prijavi kolač / voće
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {pultEntries.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {pultEntries.map((entry) => (
              <span
                key={entry.id}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                  entry.availability_status === "sold_out"
                    ? "border-red-500/20 bg-red-500/10 text-zinc-500 line-through"
                    : "border-white/10 bg-[#18181C] text-zinc-200"
                }`}
              >
                {entry.dish?.name}
                <span className="font-mono-num text-[10px] text-zinc-500">
                  {entry.confidence_score}%
                </span>
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-xs text-zinc-500">
            Još nitko danas nije javio koji su kolači, voće ili peciva na pultu.
          </p>
        )}
      </section>

      {/* Active meal preview */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-sm font-semibold text-white">
            Aktualni meni
          </h2>
          <Link
            href="/meni"
            className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-white"
          >
            Cijeli meni
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {activeMealEntries.length > 0 ? (
          <div className="space-y-2">
            {activeMealEntries.map((entry) => (
              <DishRow
                key={entry.id}
                entry={entry}
                userRating={live.userRatings[entry.id]}
                userVote={live.userVotes[entry.id]}
                permission={live.mealPermissions[entry.meal_period]}
              />
            ))}
          </div>
        ) : (
          <div className="surface-card p-4 text-xs text-zinc-400">
            Službeni meni za ovaj termin još nije objavljen na SCVZ stranici ili je menza u terminu narudžbi.{" "}
            <Link href="/meni" className="accent-text underline">
              Otvori Jela po narudžbi i pult →
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}
