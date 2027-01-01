"use client";

import Link from "next/link";
import { useState } from "react";
import { type DailyMenuEntry, useApp } from "@/components/AppProvider";
import { BottomSheet } from "@/components/BottomSheet";
import { BrandLogo } from "@/components/BrandLogo";
import { CrowdCard } from "@/components/CrowdCard";
import { GroupedMenuList } from "@/components/GroupedMenuList";
import { HourlyCrowdChart } from "@/components/HourlyCrowdChart";
import {
  IconCheck,
  IconMoon,
  IconPin,
  IconRefresh,
  IconShare,
  IconSun,
  IconUndo,
  IconX,
} from "@/components/Icons";
import { InstallBanner } from "@/components/InstallBanner";
import { OrdersCountdown } from "@/components/OrdersCountdown";
import { LINE_2_MODES, QUEUE_STAGES, type QueueStage } from "@/lib/constants";
import { SURFACE_TONES } from "@/lib/themes";

function formatCountdownClock(mins: number | null): string {
  if (mins === null) return "--:--";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function formatZagrebHHMM(iso: string | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("hr-HR", {
    timeZone: "Europe/Zagreb",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

const MEAL_HEADINGS: Record<string, string> = {
  breakfast: "Aktualni doručak",
  lunch: "Aktualni ručak",
  dinner: "Aktualna večera",
  orders: "Jela po narudžbi",
};

export default function HomePage() {
  const {
    live,
    refreshLive,
    checkInNow,
    getGpsPosition,
    getTurnstileToken,
    ensureAuthSession,
    devSimulateGps,
    setDevSimulateGps,
    canDevSimulate,
    toast,
    themePrefs,
    updateThemePrefs,
  } = useApp();

  const [refreshing, setRefreshing] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [activePultEntry, setActivePultEntry] = useState<DailyMenuEntry | null>(
    null
  );
  const [pultBusy, setPultBusy] = useState(false);

  const isLight = SURFACE_TONES[themePrefs.surfaceTone]?.mode === "light";
  const schedule = live.schedule;
  const isOpen = Boolean(schedule?.isOpen);
  const isClosedAllDay = Boolean(schedule?.isClosedAllDay);
  const line1 = live.lines.line_1;
  const line2 = live.lines.line_2;

  const pultEntries = live.entries.filter(
    (e) =>
      e.meal_period === "all_day" &&
      e.dish &&
      ["dessert", "fruit", "bakery"].includes(e.dish.category) &&
      e.availability_status !== "unconfirmed"
  );

  // Active meal entries (all official + confirmed student dishes for the active meal)
  const activeMealPeriod = schedule?.defaultMealTab ?? "lunch";
  const activeMealEntries = live.entries.filter((e) => {
    if (e.meal_period === "all_day") return false;
    if (e.availability_status === "unconfirmed") return false;
    return e.meal_period === activeMealPeriod;
  });

  // Day progress for timeline bar (when open)
  const timelinePct = (() => {
    if (!schedule || !schedule.isOpen) return 0;
    const start = toMinutes(schedule.openTime);
    const end = toMinutes(schedule.closeTime);
    const now = toMinutes(schedule.zagrebTime);
    if (end <= start) return 0;
    return Math.min(100, Math.max(2, Math.round(((now - start) / (end - start)) * 100)));
  })();

  const mealWindows =
    schedule?.allWindows.filter((w) => !w.is_orders) ?? [];
  const orderWindowCount =
    schedule?.allWindows.filter((w) => w.is_orders).length ?? 0;

  function toggleDayNight() {
    updateThemePrefs({
      ...themePrefs,
      surfaceTone: isLight ? "charcoal" : "paper",
    });
  }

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
      `Kajzajest · Menza VŽ (${schedule?.zagrebTime ?? "sada"}):`,
      isOpen
        ? `• Red 1: ${l1Meta.label} (${l1Meta.waitText})`
        : `• Zatvoreno (otvara se u ${schedule?.openTime ?? "08:00"})`,
      isOpen ? `• Red 2: ${LINE_2_MODES[l2Mode].label}` : null,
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
        toast("Sažetak kopiran za WhatsApp ili Discord.", "success");
      }
    } catch {
      // User dismissed native share sheet
    }
  }

  async function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    await refreshLive({ includeMe: false, force: false });
    window.setTimeout(() => setRefreshing(false), 550);
  }

  async function votePult(
    entry: DailyMenuEntry,
    vote: "available" | "low" | "sold_out"
  ) {
    if (pultBusy) return;
    setPultBusy(true);
    try {
      const hasSession = await ensureAuthSession();
      if (!hasSession) {
        toast("Nije moguće pokrenuti sesiju. Pokušaj ponovno.", "error");
        return;
      }
      const [gps, turnstileToken] = await Promise.all([
        getGpsPosition(),
        getTurnstileToken(),
      ]);
      const res = await fetch("/api/menu/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entry_id: entry.id,
          vote,
          ...gps,
          turnstileToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error ?? "Potvrda nije spremljena.", "error");
        return;
      }
      toast(data.message ?? "Stanje pulta ažurirano.", "success");
      setActivePultEntry(null);
      await refreshLive();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Potrebna je GPS lokacija.",
        "error"
      );
    } finally {
      setPultBusy(false);
    }
  }

  async function withdrawPultVote(entry: DailyMenuEntry) {
    if (pultBusy) return;
    setPultBusy(true);
    try {
      const res = await fetch("/api/menu/vote", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entry_id: entry.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error ?? "Povlačenje nije uspjelo.", "error");
        return;
      }
      toast(data.message ?? "Potvrda povučena.", "info");
      setActivePultEntry(null);
      await refreshLive();
    } finally {
      setPultBusy(false);
    }
  }

  const activePultUserVote = activePultEntry
    ? live.userVotes[activePultEntry.id]
    : undefined;
  const pultCanVote = live.mealPermissions.all_day?.allowed ?? false;

  return (
    <main className="page-main">
      {/* Clean Mobile Header (logo + Kajzajest + utility toolbar; desktop uses DesktopTopNav) */}
      <header
        data-nosnippet
        className="flex items-center justify-between gap-2 md:hidden"
      >
        <Link href="/" className="flex items-center gap-2.5">
          <BrandLogo className="h-8 w-8 shrink-0" />
          <span className="font-display text-lg font-bold leading-none text-[var(--fg)]">
            Kajzajest
          </span>
        </Link>

        <menu className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleDayNight}
            aria-label={isLight ? "Tamna tema" : "Svijetla tema"}
            className="btn-icon"
          >
            {isLight ? (
              <IconMoon className="h-3.5 w-3.5" />
            ) : (
              <IconSun className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={handleRefresh}
            aria-label="Osvježi podatke"
            className="btn-icon"
          >
            <IconRefresh
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="btn-pill font-mono-num text-[11px]"
          >
            <IconShare className="h-3.5 w-3.5 text-[var(--fg-muted)]" />
            <span>Podijeli</span>
          </button>
        </menu>
      </header>

      {/* Semantic Page Heading (visible on mobile & desktop for clean crawlability) */}
      <header className="flex items-baseline justify-between gap-4">
        <hgroup>
          <h1 className="font-display text-xl font-bold text-[var(--fg)] md:text-2xl">
            Kajzajest · Menza Varaždin uživo
          </h1>
          <p className="mt-0.5 text-xs text-[var(--fg-muted)] md:text-sm">
            Studentski restoran Varaždin · gužva u redovima, narudžbe i dnevni SCVZ jelovnik
          </p>
        </hgroup>
        <menu className="hidden items-center gap-2 md:flex" data-nosnippet>
          <button
            type="button"
            onClick={handleRefresh}
            className="btn-pill btn-pill-muted font-mono-num"
          >
            <IconRefresh
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            <span>Osvježi</span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="btn-pill font-mono-num"
          >
            <IconShare className="h-3.5 w-3.5 text-[var(--fg-muted)]" />
            <span>Podijeli</span>
          </button>
        </menu>
      </header>

      <InstallBanner />

      {/* Setup warning if DB migrations missing */}
      {live.needsMigration && (
        <aside className="surface-card px-4 py-3 text-xs text-[var(--fg)]">
          <p className="font-display font-bold">Baza još nije inicijalizirana</p>
          <p className="mt-1 text-[var(--fg-muted)]">
            Pokreni SQL migracije u Supabase SQL Editoru za tablice i početni katalog.
          </p>
        </aside>
      )}

      {/* Main Responsive Grid: 1 col mobile, 2 cols desktop */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[1.06fr_0.94fr] md:items-start md:gap-8">
        {/* LEFT COLUMN: Primary Hero Panel + GPS strip */}
        <section aria-label="Stanje redova" className="flex flex-col gap-3">
          {live.loading && !schedule ? (
            <article
              aria-busy="true"
              aria-label="Učitavanje stanja menze"
              className="surface-card flex min-h-[280px] flex-col justify-between p-4"
            >
              <header className="flex items-baseline justify-between gap-2">
                <p className="font-display text-sm font-bold text-[var(--fg-muted)]">
                  Stanje redova uživo
                </p>
                <span
                  data-nosnippet
                  className="font-mono-num text-[11px] text-[var(--fg-subtle)]"
                >
                  Učitavanje…
                </span>
              </header>
              <p className="my-3 text-xs leading-relaxed text-[var(--fg-muted)]">
                Kajzajest prikazuje procjenu gužve u Studentskom restoranu Varaždin za Red 1 i Red 2, aktivne termine narudžbi, ponudu na pultu te tjedni SCVZ jelovnik.
              </p>
              <div
                data-nosnippet
                className="grid grid-cols-2 divide-x divide-[var(--border)] border-t border-[var(--border)] pt-4"
              >
                <article className="pr-3">
                  <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">Red 1</p>
                  <p className="mt-1 text-sm text-[var(--fg-muted)]">Dohvaćam…</p>
                </article>
                <article className="pl-4">
                  <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">Red 2</p>
                  <p className="mt-1 text-sm text-[var(--fg-muted)]">Dohvaćam…</p>
                </article>
              </div>
            </article>
          ) : schedule && isOpen ? (
            <section className="surface-card overflow-hidden">
              {/* Live status header */}
              <div className="flex items-center justify-between gap-2 px-4 pb-2.5 pt-3.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{
                      backgroundColor: "var(--brand)",
                      boxShadow: "0 0 0 3px var(--brand-soft)",
                    }}
                  />
                  <span className="truncate font-display text-[15px] font-bold text-[var(--fg)]">
                    {schedule.activeWindow?.label ?? "Otvoreno"} u tijeku
                  </span>
                </div>
                <span className="shrink-0 font-mono-num text-[11px] text-[var(--fg-muted)]">
                  {schedule.zagrebTime}
                  {schedule.activeWindow ? ` · do ${schedule.activeWindow.end}` : ""}
                </span>
              </div>

              {/* Day timeline */}
              <div className="px-4 pb-3.5">
                <div className="relative mb-1.5 h-1.5 rounded-full bg-[var(--border)]">
                  <div
                    className="h-full rounded-full opacity-75"
                    style={{
                      width: `${timelinePct}%`,
                      backgroundColor: "var(--brand)",
                    }}
                  />
                  <span
                    className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--surface)] bg-[var(--fg)]"
                    style={{ left: `${timelinePct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between font-mono-num text-[10px] text-[var(--fg-subtle)]">
                  <span>{schedule.openTime}</span>
                  {mealWindows.slice(1).map((w) => (
                    <span
                      key={w.key}
                      className={
                        schedule.activeWindow?.key === w.key
                          ? "text-[var(--brand-fg)]"
                          : ""
                      }
                    >
                      {w.start} {w.label}
                    </span>
                  ))}
                  <span>{schedule.closeTime}</span>
                </div>

                {/* Clear Orders status bar inside Hero */}
                {schedule.orders.active && schedule.orders.current ? (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)] px-3 py-2 text-xs">
                    <span className="inline-flex min-w-0 items-center gap-2 font-medium text-[var(--brand-fg)]">
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: "var(--brand-fg)" }}
                      />
                      <span className="truncate">
                        Narudžbe{" "}
                        <span className="font-mono-num">
                          ·{" "}
                          <OrdersCountdown
                            zagrebDate={schedule.zagrebDate}
                            endTime={schedule.orders.current.end}
                            onExpire={() =>
                              void refreshLive({ includeMe: false, force: true })
                            }
                          />{" "}
                          do {schedule.orders.current.end}
                        </span>
                      </span>
                    </span>
                    <Link
                      href="/meni?tab=orders"
                      className="shrink-0 font-mono-num text-[11px] text-[var(--brand-fg)] hover:underline"
                    >
                      Otvori ›
                    </Link>
                  </div>
                ) : schedule.orders.next ? (
                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2 text-xs text-[var(--fg-subtle)]">
                    <span>
                      Sljedeće narudžbe:{" "}
                      <span className="font-mono-num text-[var(--fg-muted)]">
                        {schedule.orders.next.start}–{schedule.orders.next.end}
                      </span>
                    </span>
                    <Link
                      href="/meni?tab=orders"
                      className="shrink-0 font-mono-num text-[11px] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                    >
                      Narudžbe ›
                    </Link>
                  </div>
                ) : (
                  <p className="mt-2.5 border-t border-[var(--border)] pt-2 text-xs text-[var(--fg-subtle)]">
                    Narudžbe za danas su završene.
                  </p>
                )}

                {schedule.isHolidayOverride && schedule.note && (
                  <div className="mt-2.5 rounded-xl border border-[var(--q-med)]/35 bg-[var(--bg)]/60 px-3 py-2 text-xs">
                    <p className="font-mono-num text-[10px] uppercase tracking-wide text-[var(--q-med)]">
                      SCVZ obavijest · {schedule.openTime}–{schedule.closeTime}
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--fg-muted)]">
                      {schedule.note}
                    </p>
                  </div>
                )}
              </div>

              {/* Split 2-column Queue Board */}
              <div className="grid grid-cols-2 divide-x divide-[var(--border)] border-t border-[var(--border)]">
                <CrowdCard lineCode="line_1" state={line1} />
                <CrowdCard lineCode="line_2" state={line2} />
              </div>
            </section>
          ) : (
            /* Calm Closed Hero — zero repetition, no active GPS nag */
            <section className="surface-card overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-4 py-3">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isClosedAllDay ? "bg-[var(--q-red)]" : "bg-[var(--fg-subtle)]"
                    }`}
                  />
                  <span className="font-display text-sm font-bold text-[var(--fg-muted)]">
                    {isClosedAllDay ? "Menza danas ne radi" : "Menza je zatvorena"}
                  </span>
                </div>
                <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                  {schedule?.zagrebTime ?? "--:--"}
                </span>
              </div>

              <div className="border-t border-[var(--border)] px-4 py-4">
                {isClosedAllDay ? (
                  <div className="space-y-3">
                    <div className="flex items-baseline justify-between gap-4">
                      <div className="font-display text-3xl font-bold leading-none text-[var(--fg)]">
                        Zatvoreno
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-[var(--fg)]">
                          Neradni dan
                        </p>
                        <p className="mt-0.5 font-mono-num text-[11px] text-[var(--fg-subtle)]">
                          Blagdansko radno vrijeme
                        </p>
                      </div>
                    </div>

                    {schedule?.note && (
                      <div className="rounded-xl border border-[var(--q-med)]/35 bg-[var(--bg)]/60 px-3.5 py-2.5 text-xs">
                        <p className="font-mono-num text-[10px] uppercase tracking-wide text-[var(--q-med)]">
                          SCVZ obavijest
                        </p>
                        <p className="mt-1 leading-relaxed text-[var(--fg-muted)]">
                          {schedule.note}
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="flex items-baseline justify-between gap-4">
                      <div className="font-display text-4xl font-bold leading-none tabular text-[var(--fg)]">
                        {schedule?.minutesUntilNext !== null &&
                        schedule?.minutesUntilNext !== undefined
                          ? formatCountdownClock(schedule.minutesUntilNext)
                          : schedule?.openTime ?? "08:00"}
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-[var(--fg)]">
                          {schedule?.nextWindow
                            ? `Otvara se u ${schedule.nextWindow.start}`
                            : `Radno vrijeme ${schedule?.openTime ?? "08:00"}–${schedule?.closeTime ?? "22:00"}`}
                        </p>
                        <p className="mt-0.5 font-mono-num text-[11px] text-[var(--fg-subtle)]">
                          {schedule?.nextWindow
                            ? `Sljedeći termin · ${schedule.nextWindow.label}`
                            : "Vidimo se sutra"}
                        </p>
                      </div>
                    </div>

                    {/* Clean daily schedule */}
                    {mealWindows.length > 0 && (
                      <div className="mt-4 grid grid-cols-2 gap-x-5 gap-y-2 border-t border-[var(--border)] pt-3 text-xs">
                        {mealWindows.map((w) => (
                          <div
                            key={w.key}
                            className="flex items-baseline justify-between gap-2"
                          >
                            <span className="text-[var(--fg-muted)]">{w.label}</span>
                            <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                              {w.start}–{w.end}
                            </span>
                          </div>
                        ))}
                        {orderWindowCount > 0 && (
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-[var(--fg-muted)]">Narudžbe</span>
                            <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                              {orderWindowCount === 1
                                ? "1 termin"
                                : `${orderWindowCount} termina`}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {schedule?.isHolidayOverride && schedule.note && (
                      <div className="mt-3 rounded-xl border border-[var(--q-med)]/35 bg-[var(--bg)]/60 px-3.5 py-2.5 text-xs">
                        <p className="font-mono-num text-[10px] uppercase tracking-wide text-[var(--q-med)]">
                          SCVZ obavijest
                        </p>
                        <p className="mt-1 leading-relaxed text-[var(--fg-muted)]">
                          {schedule.note}
                        </p>
                      </div>
                    )}
                  </>
                )}
              </div>
            </section>
          )}

          {/* Quiet inline GPS Check-in strip (ONLY shown when menza is open) */}
          {isOpen && (
            <div className="flex items-center justify-between gap-3 px-0.5 pt-0.5 text-xs">
              <div className="flex min-w-0 items-center gap-2 text-[var(--fg-muted)]">
                <IconPin
                  className={`h-3.5 w-3.5 shrink-0 ${
                    live.checkIn.active
                      ? "text-[var(--brand-fg)]"
                      : "text-[var(--fg-subtle)]"
                  }`}
                />
                <span className="truncate">
                  {live.checkIn.active
                    ? (() => {
                        const until = formatZagrebHHMM(live.checkIn.expires_at);
                        return until
                          ? `Check-in aktivan · ocjenjivanje do ${until}`
                          : "Check-in aktivan · ocjenjivanje otključano";
                      })()
                    : "U menzi si ili u domu?"}
                </span>
              </div>
              {live.checkIn.active ? (
                <span className="shrink-0 font-mono-num text-[11px] text-[var(--brand-fg)]">
                  ✓ Aktivno
                </span>
              ) : (
                <button
                  type="button"
                  disabled={checkingIn}
                  onClick={async () => {
                    setCheckingIn(true);
                    await checkInNow();
                    setCheckingIn(false);
                  }}
                  className="accent-pill shrink-0 rounded-full px-3 py-1 font-mono-num text-[11px] transition hover:brightness-110 disabled:opacity-50"
                >
                  {checkingIn ? "Provjera..." : "Potvrdi GPS"}
                </button>
              )}
            </div>
          )}

          {/* Typical hourly crowd profile for today */}
          {isClosedAllDay ? null : live.loading && live.hourlyCrowd.length === 0 ? (
            <article className="hairline-section min-h-[92px]">
              <header className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-[var(--fg)]">
                  Tipična gužva danas
                </h2>
                <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                  Red 1 · po satima
                </span>
              </header>
              <p data-nosnippet className="mt-3 text-xs text-[var(--fg-subtle)]">
                Učitavanje prosjeka gužve…
              </p>
            </article>
          ) : (
            live.hourlyCrowd.length > 0 && (
              <HourlyCrowdChart
                points={live.hourlyCrowd}
                currentHour={
                  schedule?.zagrebTime
                    ? Number(schedule.zagrebTime.split(":")[0])
                    : null
                }
              />
            )
          )}

          {/* Dev-only GPS Simulator strip */}
          {canDevSimulate && (
            <div className="flex items-center justify-between border-t border-[var(--border)] pt-2.5 text-xs">
              <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                DEV · Simulacija GPS (Menza VŽ)
              </span>
              <button
                type="button"
                onClick={() => setDevSimulateGps(!devSimulateGps)}
                className={`rounded-full px-2.5 py-0.5 font-mono-num text-[11px] ${
                  devSimulateGps
                    ? "accent-pill"
                    : "border border-[var(--border-strong)] text-[var(--fg-muted)]"
                }`}
              >
                {devSimulateGps ? "UKLJUČENO" : "ISKLJUČENO"}
              </button>
            </div>
          )}
        </section>

        {/* RIGHT COLUMN: Hairline Sections (Pult + Aktualni meni) */}
        <aside aria-label="Ponuda dana" className="flex flex-col gap-6">
          {/* Danas na pultu — clickable confirmation chips, NO Sparkles, NO card box */}
          <section className="hairline-section md:border-t-0 md:pt-0">
            <header className="mb-3 flex items-baseline justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[var(--fg)]">
                Na pultu danas
              </h2>
              {isOpen ? (
                <Link
                  href="/meni#pult"
                  className="font-mono-num text-[11px] text-[var(--brand-fg)] hover:underline"
                >
                  + Dodaj stavku
                </Link>
              ) : isClosedAllDay ? (
                <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                  zatvoreno
                </span>
              ) : (
                <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                  od {schedule?.openTime ?? "08:00"}
                </span>
              )}
            </header>

            {live.loading && pultEntries.length === 0 ? (
              <p data-nosnippet className="text-sm text-[var(--fg-subtle)]">
                Učitavanje ponude na pultu…
              </p>
            ) : pultEntries.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {pultEntries.map((entry) => {
                  const isSoldOut = entry.availability_status === "sold_out";
                  const myVote = live.userVotes[entry.id];
                  const confirmedByMe = myVote === "available";
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => setActivePultEntry(entry)}
                      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] transition ${
                        isSoldOut
                          ? "border-[var(--border)] bg-transparent text-[var(--fg-subtle)] line-through"
                          : confirmedByMe
                            ? "accent-pill"
                            : "border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] hover:border-[var(--brand-border)]"
                      }`}
                    >
                      <span>{entry.dish?.name}</span>
                      <span
                        className={`font-mono-num text-[11px] ${
                          isSoldOut
                            ? "text-[var(--q-red)] no-underline"
                            : confirmedByMe
                              ? "text-[var(--brand-fg)]"
                              : "text-[var(--fg-subtle)]"
                        }`}
                      >
                        {isSoldOut
                          ? "nestalo"
                          : `${confirmedByMe ? "✓ " : ""}${Math.max(1, entry.available_votes)}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-[var(--fg-muted)]">
                {isClosedAllDay
                  ? "Menza danas ne radi."
                  : isOpen
                    ? "Još nitko danas nije prijavio kolače, voće ili peciva."
                    : `Prijave kolača, voća i peciva otvaraju se u ${schedule?.openTime ?? "08:00"}.`}
              </p>
            )}
          </section>

          {/* Aktualni meni — printed-menu hairline list */}
          <section className="hairline-section">
            <header className="mb-2 flex items-baseline justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[var(--fg)]">
                {isOpen
                  ? MEAL_HEADINGS[activeMealPeriod] ?? "Aktualni meni"
                  : "Današnji jelovnik"}
              </h2>
              <Link
                href="/meni"
                className="font-mono-num text-[11px] text-[var(--brand-fg)] hover:underline"
              >
                Cijeli tjedan →
              </Link>
            </header>

            {live.loading && activeMealEntries.length === 0 ? (
              <p
                data-nosnippet
                className="border-t border-[var(--border)] pt-3 text-sm text-[var(--fg-subtle)]"
              >
                Učitavanje današnjeg jelovnika…
              </p>
            ) : activeMealEntries.length > 0 ? (
              <GroupedMenuList
                entries={activeMealEntries}
                userRatings={live.userRatings}
                userVotes={live.userVotes}
                permission={live.mealPermissions[activeMealPeriod]}
              />
            ) : (
              <p className="pt-1 text-sm leading-relaxed text-[var(--fg-muted)]">
                {isClosedAllDay
                  ? "Menza danas ne radi prema SCVZ obavijesti."
                  : schedule?.isHolidayOverride
                    ? `SCVZ nije objavio dnevni jelovnik za blagdansko radno vrijeme (${schedule.openTime}–${schedule.closeTime}). Studenti u menzi mogu dodati jela koja su danas na liniji.`
                    : "Službeni meni za ovaj termin još nije objavljen na SCVZ stranici."}{" "}
                <Link
                  href="/meni"
                  className="text-[var(--brand-fg)] underline underline-offset-2"
                >
                  {isClosedAllDay ? "Pogledaj tjedni raspored" : "Otvori jelovnik i pult"}
                </Link>
              </p>
            )}
          </section>
        </aside>
      </div>

      {/* Quick Bottom Sheet for Pult confirmation chips */}
      <BottomSheet
        open={Boolean(activePultEntry)}
        onClose={() => setActivePultEntry(null)}
        title={activePultEntry?.dish?.name ?? "Stavka na pultu"}
        subtitle={
          activePultEntry
            ? `Potvrda na pultu · ${Math.max(1, activePultEntry.available_votes)} studenata javilo da ima`
            : undefined
        }
      >
        {activePultEntry && (
          <div className="space-y-3">
            {pultCanVote ? (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={pultBusy}
                    onClick={() => votePult(activePultEntry, "available")}
                    className={`flex flex-col items-center gap-1 rounded-xl border py-3 text-xs font-medium transition disabled:opacity-50 ${
                      activePultUserVote === "available"
                        ? "accent-pill"
                        : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg)] hover:border-[var(--brand-border)]"
                    }`}
                  >
                    <IconCheck className="h-4 w-4 text-[var(--q-low)]" />
                    <span>Ima (+1)</span>
                  </button>
                  <button
                    type="button"
                    disabled={pultBusy}
                    onClick={() => votePult(activePultEntry, "low")}
                    className={`flex flex-col items-center gap-1 rounded-xl border py-3 text-xs font-medium transition disabled:opacity-50 ${
                      activePultUserVote === "low"
                        ? "border-[var(--q-med)] bg-[var(--surface-raised)] text-[var(--q-med)]"
                        : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg)] hover:border-[var(--q-med)]"
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: "var(--q-med)" }}
                    />
                    <span>Pri kraju</span>
                  </button>
                  <button
                    type="button"
                    disabled={pultBusy}
                    onClick={() => votePult(activePultEntry, "sold_out")}
                    className={`flex flex-col items-center gap-1 rounded-xl border py-3 text-xs font-medium transition disabled:opacity-50 ${
                      activePultUserVote === "sold_out"
                        ? "border-[var(--q-red)] bg-[var(--surface-raised)] text-[var(--q-red)]"
                        : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg)] hover:border-[var(--q-red)]"
                    }`}
                  >
                    <IconX className="h-4 w-4 text-[var(--q-red)]" />
                    <span>Nestalo</span>
                  </button>
                </div>

                {activePultUserVote && (
                  <button
                    type="button"
                    disabled={pultBusy}
                    onClick={() => withdrawPultVote(activePultEntry)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] py-2 text-xs text-[var(--fg-muted)] transition hover:text-[var(--fg)] disabled:opacity-50"
                  >
                    <IconUndo className="h-3.5 w-3.5" />
                    <span>Povuci moju potvrdu</span>
                  </button>
                )}
              </>
            ) : (
              <p className="text-xs text-[var(--fg-muted)]">
                Potvrđivanje stavki na pultu dostupno je dok je menza otvorena.
              </p>
            )}
          </div>
        )}
      </BottomSheet>
    </main>
  );
}
