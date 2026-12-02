"use client";

import { ChevronRight, Flame, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FACULTY_LABELS, type Faculty } from "@/lib/constants";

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

export default function LjestvicaPage() {
  const [period, setPeriod] = useState<"week" | "all">("week");
  const [faculty, setFaculty] = useState<"all" | Faculty>("all");
  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [facultySummary, setFacultySummary] = useState({
    foi: 0,
    sjever: 0,
    other: 0,
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/leaderboard?period=${period}&faculty=${faculty}`, {
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setEntries(data.entries ?? []);
        setFacultySummary(data.facultySummary ?? { foi: 0, sjever: 0, other: 0 });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period, faculty]);

  const foiSjeverTotal = facultySummary.foi + facultySummary.sjever;
  const foiPct =
    foiSjeverTotal > 0 ? Math.round((facultySummary.foi / foiSjeverTotal) * 100) : 50;
  const sjeverPct = 100 - foiPct;

  return (
    <main className="flex flex-1 flex-col gap-4 px-4 pt-4">
      <header>
        <h1 className="text-lg font-semibold tracking-tight text-white">
          Ljestvica doprinosa
        </h1>
        <p className="text-xs text-zinc-500">
          Bodovi se dobivaju samo za potvrđene i točne prijave (max 80/dan).
        </p>
      </header>

      {/* Period toggle */}
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-[#111114] p-1">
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
            className={`rounded-lg py-2 text-xs font-medium transition ${
              period === t.key
                ? "accent-pill"
                : "border border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* FOI vs Sjever subtle comparison bar */}
      <section className="surface-card p-3.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-zinc-200">
            FOI <span className="font-mono-num text-zinc-400">({facultySummary.foi})</span>
          </span>
          <span className="text-[11px] text-zinc-500">
            {period === "week" ? "Tjedni omjer" : "Ukupni omjer"}
          </span>
          <span className="font-semibold text-zinc-200">
            <span className="font-mono-num text-zinc-400">({facultySummary.sjever})</span>{" "}
            Sjever
          </span>
        </div>
        <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-white/[0.06]">
          <div
            className="accent-bg transition-all"
            style={{ width: `${foiPct}%` }}
          />
          <div
            className="bg-zinc-400 transition-all"
            style={{ width: `${sjeverPct}%` }}
          />
        </div>
      </section>

      {/* Faculty filter chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {(["all", "foi", "sjever", "other"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFaculty(f)}
            className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              faculty === f
                ? "border-white/25 bg-white/10 text-white"
                : "border-white/[0.08] bg-[#111114] text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {f === "all" ? "Svi fakulteti" : FACULTY_LABELS[f].label}
          </button>
        ))}
      </div>

      {/* Leaderboard list */}
      <section className="space-y-2">
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-16 animate-pulse rounded-xl border border-white/[0.06] bg-[#111114]"
              />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="surface-card flex flex-col items-center gap-2 py-10 text-center">
            <Trophy className="h-7 w-7 text-zinc-600" />
            <p className="text-sm font-medium text-zinc-300">
              Ljestvica je trenutno prazna
            </p>
            <p className="max-w-xs text-xs text-zinc-500">
              Budi prvi koji prijavi stanje gužve ili kolače u menzi i preuzmi #1!
            </p>
          </div>
        ) : (
          entries.map((entry) => (
            <Link
              key={entry.id}
              href={`/u/${entry.handle}`}
              className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#121216] px-3.5 py-2.5 transition hover:border-white/15 hover:bg-[#16161C]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={`w-6 text-center font-mono-num text-sm font-semibold ${
                    entry.rank === 1
                      ? "text-amber-300"
                      : entry.rank === 2
                        ? "text-zinc-200"
                        : entry.rank === 3
                          ? "text-amber-600"
                          : "text-zinc-500"
                  }`}
                >
                  {entry.rank}
                </span>

                <Avatar
                  name={entry.public_name}
                  imageUrl={entry.public_avatar_url}
                  isAnonymous={entry.is_anonymous}
                  size="sm"
                />

                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-100">
                    {entry.public_name}
                  </p>
                  <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                    <span>{entry.level.title}</span>
                    {entry.public_faculty && (
                      <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-zinc-300">
                        {FACULTY_LABELS[entry.public_faculty].short}
                      </span>
                    )}
                    {entry.streak_days >= 2 && (
                      <span className="inline-flex items-center gap-0.5 text-amber-400/90">
                        <Flame className="h-3 w-3" />
                        {entry.streak_days}d
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <div className="text-right">
                  <p className="font-mono-num text-sm font-semibold text-white">
                    {period === "week" ? entry.points_week : entry.points_total}
                  </p>
                  <p className="text-[10px] text-zinc-500">
                    {entry.accuracy_pct !== null ? `${entry.accuracy_pct}% toč.` : "bod."}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-zinc-600" />
              </div>
            </Link>
          ))
        )}
      </section>
    </main>
  );
}
