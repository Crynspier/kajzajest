"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { IconChevronRight, IconFlame } from "@/components/Icons";
import { FACULTIES, FACULTY_LABELS, type Faculty } from "@/lib/constants";

interface LeaderboardEntry {
  id: string;
  handle: string;
  public_name: string;
  public_avatar_url: string | null;
  public_faculty: Faculty | null;
  is_anonymous: boolean;
  points_total: number;
  points_week: number;
  reports_total: number;
  accuracy_pct: number | null;
  streak_days: number;
  rank: number;
  level: { level: number; title: string };
}

const EMPTY_FACULTY_SUMMARY: Record<Faculty, number> = {
  foi: 0,
  sjever: 0,
  gfv: 0,
  ttf: 0,
  other: 0,
};

interface CachedLeaderboard {
  entries: LeaderboardEntry[];
  facultySummary: Record<Faculty, number>;
}

// In-memory stale-while-revalidate cache keyed by `${period}:${faculty}`
const leaderboardCache = new Map<string, CachedLeaderboard>();

export default function LjestvicaPage() {
  const [period, setPeriod] = useState<"week" | "all">("week");
  const [faculty, setFaculty] = useState<"all" | Faculty>("all");
  const [loading, setLoading] = useState(() => !leaderboardCache.has("week:all"));
  const [entries, setEntries] = useState<LeaderboardEntry[]>(
    () => leaderboardCache.get("week:all")?.entries ?? []
  );
  const [facultySummary, setFacultySummary] = useState<Record<Faculty, number>>(
    () => leaderboardCache.get("week:all")?.facultySummary ?? EMPTY_FACULTY_SUMMARY
  );

  useEffect(() => {
    let active = true;
    const cacheKey = `${period}:${faculty}`;
    const cached = leaderboardCache.get(cacheKey);
    if (cached) {
      setEntries(cached.entries);
      setFacultySummary(cached.facultySummary);
      setLoading(false);
    } else {
      setLoading(true);
    }

    fetch(`/api/leaderboard?period=${period}&faculty=${faculty}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const nextEntries: LeaderboardEntry[] = data.entries ?? [];
        const nextSummary: Record<Faculty, number> = {
          ...EMPTY_FACULTY_SUMMARY,
          ...(data.facultySummary ?? {}),
        };
        leaderboardCache.set(cacheKey, {
          entries: nextEntries,
          facultySummary: nextSummary,
        });
        setEntries(nextEntries);
        setFacultySummary(nextSummary);
      })
      .catch(() => {
        // Keep any cached leaderboard entries visible if offline or transient error
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period, faculty]);

  const FACULTY_BAR_TONES = [
    "var(--brand)",
    "var(--q-med)",
    "var(--fg-muted)",
    "var(--fg-subtle)",
    "var(--border-strong)",
  ] as const;

  const facultyRanking = FACULTIES.filter(
    (f) => f !== "other" || facultySummary.other > 0
  )
    .map((f) => ({ key: f, pts: facultySummary[f] ?? 0 }))
    .sort((a, b) => b.pts - a.pts);
  const facultyTotal = facultyRanking.reduce((sum, item) => sum + item.pts, 0);

  return (
    <main className="flex flex-1 flex-col gap-5 px-4 pt-4 md:px-6 md:pt-7">
      <header>
        <h1 className="font-display text-2xl font-bold text-[var(--fg)]">
          Ljestvica doprinosa
        </h1>
        <p className="mt-0.5 text-sm text-[var(--fg-muted)]">
          Bodovi se dodjeljuju samo za potvrđene i točne prijave (do 80 dnevno).
        </p>
      </header>

      {/* Underlined period tabs */}
      <div className="flex items-center gap-6 border-b border-[var(--border)]">
        {(
          [
            { key: "week", label: "Ovaj tjedan" },
            { key: "all", label: "Ukupno" },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setPeriod(t.key)}
            className={`border-b-2 pb-2.5 pt-1 font-display text-sm font-bold transition ${
              period === t.key
                ? "border-[var(--brand)] text-[var(--fg)]"
                : "border-transparent text-[var(--fg-muted)] hover:text-[var(--fg)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Single primary framed panel: proportional points ratio across faculties */}
      <section className="surface-card p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-sm font-bold text-[var(--fg)]">
            Omjer bodova po fakultetima
          </h2>
          <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
            {facultyTotal > 0
              ? period === "week"
                ? "Tjedni omjer"
                : "Ukupni omjer"
              : "Čeka prve bodove"}
          </span>
        </div>

        {/* Stacked proportional ratio bar */}
        <div className="mt-2.5 flex h-2 overflow-hidden rounded-full bg-[var(--border)]">
          {facultyTotal > 0 &&
            facultyRanking.map((item, idx) => {
              if (item.pts <= 0) return null;
              const pct = (item.pts / facultyTotal) * 100;
              return (
                <div
                  key={item.key}
                  className="h-full transition-all"
                  style={{
                    width: `${pct}%`,
                    backgroundColor:
                      FACULTY_BAR_TONES[idx % FACULTY_BAR_TONES.length],
                  }}
                />
              );
            })}
        </div>

        {/* Compact share legend */}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
          {facultyRanking.map((item, idx) => {
            const sharePct =
              facultyTotal > 0
                ? Math.round((item.pts / facultyTotal) * 100)
                : 0;
            return (
              <span
                key={item.key}
                className="inline-flex items-center gap-1.5"
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{
                    backgroundColor:
                      item.pts > 0
                        ? FACULTY_BAR_TONES[idx % FACULTY_BAR_TONES.length]
                        : "var(--border-strong)",
                  }}
                />
                <span
                  className={
                    item.pts > 0
                      ? "font-medium text-[var(--fg)]"
                      : "text-[var(--fg-subtle)]"
                  }
                >
                  {FACULTY_LABELS[item.key].short}
                </span>
                <span className="font-mono-num text-[11px] text-[var(--fg-muted)]">
                  {sharePct}%
                </span>
                {item.pts > 0 && (
                  <span className="font-mono-num text-[10px] text-[var(--fg-subtle)]">
                    ({item.pts})
                  </span>
                )}
              </span>
            );
          })}
        </div>
      </section>

      {/* Faculty filter chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(["all", ...FACULTIES] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFaculty(f)}
            className={`pressable min-h-[38px] rounded-full border px-3.5 py-1.5 font-mono-num text-[11px] ${
              faculty === f
                ? "accent-pill"
                : "border-[var(--border)] bg-transparent text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
            }`}
          >
            {f === "all" ? "Svi" : FACULTY_LABELS[f].short}
          </button>
        ))}
      </div>

      {/* Leaderboard hairline list */}
      <section className="border-t border-[var(--border)]">
        {loading ? (
          <div className="divide-y divide-[var(--border)]">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center justify-between py-3.5">
                <div className="h-4 w-44 animate-pulse rounded bg-[var(--surface)]" />
                <div className="h-4 w-10 animate-pulse rounded bg-[var(--surface)]" />
              </div>
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="flex flex-col items-start justify-between gap-3 py-6 sm:flex-row sm:items-center">
            <div>
              <p className="font-display text-base font-bold text-[var(--fg)]">
                Ljestvica je trenutno prazna
              </p>
              <p className="mt-0.5 text-sm text-[var(--fg-muted)]">
                Prijavi stanje gužve ili kolače na pultu i preuzmi prvo mjesto.
              </p>
            </div>
            <Link
              href="/"
              className="accent-pill shrink-0 rounded-full px-4 py-1.5 font-mono-num text-xs"
            >
              Prijavi prvi →
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {entries.map((entry) => (
              <Link
                key={entry.id}
                href={`/u/${entry.handle}`}
                className="group flex items-center justify-between gap-3 py-3 transition-colors hover:bg-[var(--surface)]/50"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`w-6 font-mono-num text-xs ${
                      entry.rank === 1
                        ? "text-[var(--q-med)]"
                        : "text-[var(--fg-subtle)]"
                    }`}
                  >
                    {String(entry.rank).padStart(2, "0")}
                  </span>

                  <Avatar
                    name={entry.public_name}
                    imageUrl={entry.public_avatar_url}
                    isAnonymous={entry.is_anonymous}
                    size="sm"
                  />

                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[var(--fg)] group-hover:text-[var(--brand-fg)]">
                      {entry.public_name}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-[var(--fg-subtle)]">
                      <span>{entry.level.title}</span>
                      {entry.public_faculty && (
                        <span className="font-mono-num">
                          · {FACULTY_LABELS[entry.public_faculty].short}
                        </span>
                      )}
                      {entry.streak_days >= 2 && (
                        <span className="inline-flex items-center gap-0.5 font-mono-num text-[var(--q-med)]">
                          <IconFlame className="h-3 w-3" />
                          {entry.streak_days}d
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <div className="text-right">
                    <p className="font-mono-num text-sm text-[var(--fg)]">
                      {period === "week" ? entry.points_week : entry.points_total}
                    </p>
                    <p className="font-mono-num text-[10px] text-[var(--fg-subtle)]">
                      {entry.accuracy_pct !== null
                        ? `${entry.accuracy_pct}% toč.`
                        : "bod."}
                    </p>
                  </div>
                  <IconChevronRight className="h-4 w-4 text-[var(--fg-subtle)]" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
