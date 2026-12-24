"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { IconArrowLeft, IconFlame, IconLock } from "@/components/Icons";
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
        const loaded: PublicProfile | null = data.profile ?? null;
        setProfile(loaded);
        if (loaded?.public_name) {
          document.title = `${loaded.public_name} | Kajzajest`;
        }
      })
      .catch(() => setNotFound(true));
  }, [params?.handle]);

  if (notFound) {
    return (
      <main className="flex flex-1 flex-col gap-5 px-4 pt-6 md:px-6">
        <Link
          href="/ljestvica"
          className="inline-flex items-center gap-1.5 font-mono-num text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]"
        >
          <IconArrowLeft className="h-3.5 w-3.5" />
          Natrag na ljestvicu
        </Link>
        <p className="border-t border-[var(--border)] pt-4 text-sm text-[var(--fg-muted)]">
          Profil nije pronađen.
        </p>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="flex flex-1 flex-col gap-3 px-4 pt-6 md:px-6">
        <div className="h-36 animate-pulse rounded-2xl bg-[var(--surface)]" />
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col gap-6 px-4 pt-4 md:px-6 md:pt-7">
      <Link
        href="/ljestvica"
        className="inline-flex items-center gap-1.5 font-mono-num text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]"
      >
        <IconArrowLeft className="h-3.5 w-3.5" />
        Natrag na ljestvicu
      </Link>

      <section className="flex items-center gap-4">
        <Avatar
          name={profile.public_name}
          imageUrl={profile.public_avatar_url}
          isAnonymous={profile.is_anonymous}
          size="lg"
        />
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-[var(--fg)]">
            {profile.public_name}
          </h1>
          <p className="mt-0.5 font-mono-num text-xs text-[var(--fg-muted)]">
            Razina {profile.level.level} · {profile.level.title}
            {profile.public_faculty && FACULTY_LABELS[profile.public_faculty]
              ? ` · ${FACULTY_LABELS[profile.public_faculty].label}`
              : ""}
          </p>
        </div>
      </section>

      {profile.is_anonymous && (
        <p className="flex items-start gap-2 border-t border-[var(--border)] pt-4 text-xs text-[var(--fg-muted)]">
          <IconLock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--fg-subtle)]" />
          <span>
            Anonimni način je uključen. Ime i slika su skriveni, a statistika doprinosa je javna radi transparentnosti ljestvice.
          </span>
        </p>
      )}

      <section className="grid grid-cols-2 gap-6 border-y border-[var(--border)] py-5 sm:grid-cols-4">
        <div>
          <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
            Tjedni rang
          </p>
          <p className="mt-1 font-display text-2xl font-bold tabular text-[var(--fg)]">
            #{profile.weekly_rank}
          </p>
          <p className="font-mono-num text-[11px] text-[var(--fg-muted)]">
            {profile.points_week} bod. tjedno
          </p>
        </div>

        <div>
          <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
            Točnost
          </p>
          <p className="mt-1 font-display text-2xl font-bold tabular text-[var(--brand-fg)]">
            {profile.accuracy_pct !== null ? `${profile.accuracy_pct}%` : "—"}
          </p>
          <p className="font-mono-num text-[11px] text-[var(--fg-muted)]">
            {profile.reports_total} prijava
          </p>
        </div>

        <div>
          <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
            Ukupno bodova
          </p>
          <p className="mt-1 font-display text-2xl font-bold tabular text-[var(--fg)]">
            {profile.points_total}
          </p>
        </div>

        <div>
          <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
            Aktivni niz
          </p>
          <p className="mt-1 inline-flex items-center gap-1 font-display text-2xl font-bold tabular text-[var(--q-med)]">
            <IconFlame className="h-4 w-4" />
            {profile.streak_days}d
          </p>
        </div>
      </section>
    </main>
  );
}
