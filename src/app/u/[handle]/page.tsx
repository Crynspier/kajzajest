"use client";

import { ArrowLeft, CheckCircle2, Flame, Lock, Trophy } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FACULTY_LABELS, type Faculty } from "@/lib/constants";

interface PublicProfile {
  handle: string;
  public_name: string;
  public_avatar_url: string | null;
  public_faculty: Faculty | null;
  is_anonymous: boolean;
  points_total: number;
  points_week: number;
  reports_total: number;
  reports_accurate: number;
  accuracy_pct: number | null;
  streak_days: number;
  weekly_rank: number;
  created_at: string;
  level: { level: number; title: string; progressPct: number };
}

export default function PublicProfilePage() {
  const params = useParams<{ handle: string }>();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!params?.handle) return;
    fetch(`/api/profile/${encodeURIComponent(params.handle)}`, {
      cache: "no-store",
    })
      .then(async (r) => {
        if (!r.ok) {
          setNotFound(true);
          return;
        }
        const data = await r.json();
        setProfile(data.profile ?? null);
      })
      .catch(() => setNotFound(true));
  }, [params?.handle]);

  if (notFound) {
    return (
      <main className="flex flex-1 flex-col gap-4 px-4 pt-6">
        <Link
          href="/ljestvica"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Natrag na ljestvicu
        </Link>
        <div className="surface-card p-6 text-center text-sm text-zinc-400">
          Profil nije pronađen.
        </div>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="flex flex-1 flex-col gap-3 px-4 pt-6">
        <div className="h-44 animate-pulse rounded-2xl bg-[#111114]" />
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col gap-4 px-4 pt-4">
      <Link
        href="/ljestvica"
        className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        Natrag na ljestvicu
      </Link>

      <section className="surface-card p-5">
        <div className="flex items-center gap-4">
          <Avatar
            name={profile.public_name}
            imageUrl={profile.public_avatar_url}
            isAnonymous={profile.is_anonymous}
            size="lg"
          />
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold text-white">
              {profile.public_name}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              <span>
                Razina {profile.level.level} • {profile.level.title}
              </span>
              {profile.public_faculty && (
                <span className="rounded bg-white/[0.07] px-1.5 py-0.5 text-[11px] text-zinc-200">
                  {FACULTY_LABELS[profile.public_faculty].label}
                </span>
              )}
            </div>
          </div>
        </div>

        {profile.is_anonymous && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0D0D10] px-3 py-2 text-xs text-zinc-400">
            <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
            <span>
              Korisnik ima uključen anonimni način — ime i profilna slika su skriveni, a statistika doprinosa je javna radi transparentnosti ljestvice.
            </span>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="surface-raised p-3">
            <p className="flex items-center gap-1.5 text-[11px] text-zinc-500">
              <Trophy className="h-3.5 w-3.5 text-amber-300" />
              Tjedni rang
            </p>
            <p className="mt-1 font-mono-num text-xl font-semibold text-white">
              #{profile.weekly_rank}
            </p>
            <p className="font-mono-num text-[11px] text-zinc-400">
              {profile.points_week} bod. ovaj tjedan
            </p>
          </div>

          <div className="surface-raised p-3">
            <p className="flex items-center gap-1.5 text-[11px] text-zinc-500">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#5CC481]" />
              Točnost prijava
            </p>
            <p className="mt-1 font-mono-num text-xl font-semibold text-white">
              {profile.accuracy_pct !== null ? `${profile.accuracy_pct}%` : "—"}
            </p>
            <p className="font-mono-num text-[11px] text-zinc-400">
              {profile.reports_total} prijava ukupno
            </p>
          </div>

          <div className="surface-raised p-3">
            <p className="text-[11px] text-zinc-500">Ukupno bodova</p>
            <p className="mt-1 font-mono-num text-xl font-semibold text-white">
              {profile.points_total}
            </p>
          </div>

          <div className="surface-raised p-3">
            <p className="flex items-center gap-1.5 text-[11px] text-zinc-500">
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              Aktivni niz
            </p>
            <p className="mt-1 font-mono-num text-xl font-semibold text-white">
              {profile.streak_days} dana
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
