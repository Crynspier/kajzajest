"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Avatar } from "@/components/Avatar";
import { CustomSelect, ToggleSwitch } from "@/components/FormControls";
import {
  BrandDiscord,
  BrandGoogle,
  IconArrowUpRight,
  IconCheck,
  IconFlame,
  IconLogout,
} from "@/components/Icons";
import { ThemePicker } from "@/components/ThemePicker";
import { FACULTIES, FACULTY_LABELS, type Faculty } from "@/lib/constants";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface ProfilePayload {
  id: string;
  handle: string;
  display_name: string | null;
  avatar_source: "google" | "discord" | "monogram";
  google_avatar_url: string | null;
  discord_avatar_url: string | null;
  faculty: Faculty | null;
  is_anonymous: boolean;
  hide_faculty_when_anon: boolean;
  points_total: number;
  points_week: number;
  reports_total: number;
  reports_accurate: number;
  streak_days: number;
  role: "user" | "admin";
  level: {
    level: number;
    title: string;
    progressPct: number;
    nextLevel: { level: number; minPoints: number; title: string } | null;
  };
}

interface AuthUserSummary {
  id: string;
  is_anonymous_auth: boolean;
  email: string | null;
  providers: string[];
}

interface PointEntry {
  id: string;
  reason: string;
  points: number;
  created_at: string;
}

const REASON_LABELS: Record<string, string> = {
  crowd_consensus: "Potvrđena prijava gužve",
  first_report_slot: "Prva prijava gužve (potvrđeno)",
  first_dish_confirmed: "Prvi prijavio jelo ili pult (potvrđeno)",
  dish_confirmed: "Potvrđen status jela",
  dish_rating: "Dnevna ocjena jela",
  daily_streak: "Dnevni niz",
};

interface CachedProfileSnapshot {
  user: AuthUserSummary | null;
  profile: ProfilePayload | null;
  recentPoints: PointEntry[];
}

// In-memory stale-while-revalidate cache so revisiting /profil renders
// immediately without a loading skeleton flash while refreshing in background.
let cachedProfileSnapshot: CachedProfileSnapshot | null = null;
// Monotonic epoch prevents an in-flight GET from overwriting a newer sign-out or PATCH.
let profileCacheEpoch = 0;

export default function ProfilPage() {
  const { toast, authReady, getTurnstileToken, ensureAuthSession, refreshLive } =
    useApp();
  const [loading, setLoading] = useState(() => cachedProfileSnapshot === null);
  const [startingGuest, setStartingGuest] = useState(false);
  const [saving, setSaving] = useState(false);
  const [user, setUser] = useState<AuthUserSummary | null>(
    () => cachedProfileSnapshot?.user ?? null
  );
  const [profile, setProfile] = useState<ProfilePayload | null>(
    () => cachedProfileSnapshot?.profile ?? null
  );
  const [recentPoints, setRecentPoints] = useState<PointEntry[]>(
    () => cachedProfileSnapshot?.recentPoints ?? []
  );

  const [displayName, setDisplayName] = useState(
    () => cachedProfileSnapshot?.profile?.display_name ?? ""
  );
  const [handle, setHandle] = useState(
    () => cachedProfileSnapshot?.profile?.handle ?? ""
  );
  const [faculty, setFaculty] = useState<Faculty | "">(
    () => cachedProfileSnapshot?.profile?.faculty ?? ""
  );
  const [isAnonymous, setIsAnonymous] = useState(
    () => cachedProfileSnapshot?.profile?.is_anonymous ?? false
  );
  const [hideFacultyWhenAnon, setHideFacultyWhenAnon] = useState(
    () => cachedProfileSnapshot?.profile?.hide_faculty_when_anon ?? false
  );
  const [avatarSource, setAvatarSource] = useState<"google" | "discord" | "monogram">(
    () => cachedProfileSnapshot?.profile?.avatar_source ?? "monogram"
  );

  const [magicEmail, setMagicEmail] = useState("");
  const [sendingLink, setSendingLink] = useState(false);
  const dirtyRef = useRef(false);

  const loadProfile = useCallback(async (opts?: { silent?: boolean }) => {
    const reqEpoch = profileCacheEpoch;
    const showSkeleton = !opts?.silent && cachedProfileSnapshot === null;
    if (showSkeleton) setLoading(true);
    try {
      const res = await fetch("/api/profile", { cache: "no-store" });
      if (!res.ok || reqEpoch !== profileCacheEpoch) return;
      const data = await res.json();
      if (reqEpoch !== profileCacheEpoch) return;
      const nextUser: AuthUserSummary | null = data.user ?? null;
      const nextProfile: ProfilePayload | null = data.profile ?? null;
      const nextPoints: PointEntry[] = data.recentPoints ?? [];

      const prevUserId = cachedProfileSnapshot?.user?.id ?? null;
      const hadProfile = Boolean(cachedProfileSnapshot?.profile);
      const userChanged = prevUserId !== (nextUser?.id ?? null);

      cachedProfileSnapshot = {
        user: nextUser,
        profile: nextProfile,
        recentPoints: nextPoints,
      };

      setUser(nextUser);
      setRecentPoints(nextPoints);
      setProfile(nextProfile);

      if (nextProfile) {
        if (!dirtyRef.current || userChanged || !hadProfile) {
          setDisplayName(nextProfile.display_name ?? "");
          setHandle(nextProfile.handle);
          setFaculty(nextProfile.faculty ?? "");
          setIsAnonymous(nextProfile.is_anonymous);
          setHideFacultyWhenAnon(nextProfile.hide_faculty_when_anon);
          setAvatarSource(nextProfile.avatar_source);
          dirtyRef.current = false;
        }
      } else {
        setDisplayName("");
        setHandle("");
        setFaculty("");
        setIsAnonymous(false);
        setHideFacultyWhenAnon(false);
        setAvatarSource("monogram");
        dirtyRef.current = false;
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;

    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const queryParams = new URLSearchParams(window.location.search);
    const errCode =
      hashParams.get("error_code") || queryParams.get("auth_error");

    if (errCode === "identity_already_exists") {
      const pendingProvider = window.sessionStorage.getItem(
        "kajzajest_pending_oauth"
      ) as "google" | "discord" | null;
      const alreadyRetried = window.sessionStorage.getItem(
        "kajzajest_oauth_retried"
      );

      window.history.replaceState({}, "", "/profil");

      if (pendingProvider && !alreadyRetried) {
        window.sessionStorage.setItem("kajzajest_oauth_retried", "1");
        const supabase = createSupabaseBrowserClient();
        toast(
          "Račun već postoji. Prijavljujem te na tvoj postojeći profil...",
          "info"
        );
        supabase.auth.signInWithOAuth({
          provider: pendingProvider,
          options: { redirectTo: `${window.location.origin}/auth/callback` },
        });
        return;
      }

      window.sessionStorage.removeItem("kajzajest_pending_oauth");
      window.sessionStorage.removeItem("kajzajest_oauth_retried");
      toast(
        "Taj račun je već povezan s postojećim profilom. Odjavi trenutni ili se prijavi direktno.",
        "error"
      );
    } else if (errCode) {
      window.history.replaceState({}, "", "/profil");
      toast(`Greška kod prijave (${errCode}). Pokušaj ponovno.`, "error");
    } else {
      window.sessionStorage.removeItem("kajzajest_pending_oauth");
      window.sessionStorage.removeItem("kajzajest_oauth_retried");
    }

    loadProfile({ silent: cachedProfileSnapshot !== null });
  }, [authReady, loadProfile, toast]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: displayName.trim() || null,
          handle: handle.trim().toLowerCase(),
          faculty: faculty || null,
          is_anonymous: isAnonymous,
          hide_faculty_when_anon: hideFacultyWhenAnon,
          avatar_source: avatarSource,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error ?? "Spremanje nije uspjelo.", "error");
        return;
      }
      profileCacheEpoch += 1;
      setProfile(data.profile);
      setHandle(data.profile.handle);
      setDisplayName(data.profile.display_name ?? "");
      dirtyRef.current = false;
      cachedProfileSnapshot = {
        user,
        profile: data.profile,
        recentPoints,
      };
      toast("Postavke profila spremljene.", "success");
    } finally {
      setSaving(false);
    }
  }

  async function connectOAuth(provider: "google" | "discord") {
    const supabase = createSupabaseBrowserClient();
    const redirectTo = `${window.location.origin}/auth/callback`;

    window.sessionStorage.setItem("kajzajest_pending_oauth", provider);
    window.sessionStorage.removeItem("kajzajest_oauth_retried");

    const hasAnonymousProgress =
      Boolean(user?.is_anonymous_auth) &&
      ((profile?.points_total ?? 0) > 0 || (profile?.reports_total ?? 0) > 0);
    const isLinkingSecondProvider = Boolean(user && !user.is_anonymous_auth);

    if (hasAnonymousProgress || isLinkingSecondProvider) {
      const { error } = await supabase.auth.linkIdentity({
        provider,
        options: { redirectTo },
      });
      if (!error) return;
    }

    const { error: signInErr } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo },
    });
    if (signInErr) {
      toast(
        `Prijava putem ${provider === "google" ? "Googlea" : "Discorda"} nije uspjela: ${signInErr.message}`,
        "error"
      );
    }
  }

  async function sendEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!magicEmail.trim()) return;
    setSendingLink(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const redirectTo = `${window.location.origin}/auth/callback`;
      const captchaToken = (await getTurnstileToken()) ?? undefined;

      if (user?.is_anonymous_auth) {
        const { error } = await supabase.auth.updateUser(
          { email: magicEmail.trim() },
          { emailRedirectTo: redirectTo }
        );
        if (!error) {
          toast(
            "Link za potvrdu poslan je na email. Klikni ga da trajno spremiš svoj napredak.",
            "success"
          );
          setMagicEmail("");
          return;
        }
        const msg = error.message.toLowerCase();
        if (
          msg.includes("already") ||
          msg.includes("registered") ||
          msg.includes("exists")
        ) {
          const { error: otpErr } = await supabase.auth.signInWithOtp({
            email: magicEmail.trim(),
            options: { emailRedirectTo: redirectTo, captchaToken },
          });
          if (otpErr) {
            toast(otpErr.message, "error");
            return;
          }
          toast(
            "Taj email već ima profil. Poslali smo link za prijavu na postojeći račun.",
            "success"
          );
          setMagicEmail("");
          return;
        }
        toast(error.message, "error");
        return;
      }

      const { error } = await supabase.auth.signInWithOtp({
        email: magicEmail.trim(),
        options: { emailRedirectTo: redirectTo, captchaToken },
      });
      if (error) {
        toast(error.message, "error");
        return;
      }
      toast("Link za prijavu poslan je na email.", "success");
      setMagicEmail("");
    } finally {
      setSendingLink(false);
    }
  }

  async function handleSignOut() {
    profileCacheEpoch += 1;
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    cachedProfileSnapshot = null;
    dirtyRef.current = false;
    setUser(null);
    setProfile(null);
    setRecentPoints([]);
    setDisplayName("");
    setHandle("");
    setFaculty("");
    setIsAnonymous(false);
    setHideFacultyWhenAnon(false);
    setAvatarSource("monogram");
    toast("Odjavljen si.", "info");
    await refreshLive({ includeMe: true, force: false });
  }

  async function startGuestSession() {
    if (startingGuest) return;
    setStartingGuest(true);
    try {
      const ok = await ensureAuthSession();
      if (!ok) {
        toast("Nije moguće pokrenuti gost sesiju. Pokušaj ponovno.", "error");
        return;
      }
      await loadProfile({ silent: true });
      toast("Gost sesija aktivirana na ovom uređaju.", "success");
    } finally {
      setStartingGuest(false);
    }
  }

  const providers = new Set(user?.providers ?? []);
  const previewAvatarUrl =
    avatarSource === "google"
      ? profile?.google_avatar_url
      : avatarSource === "discord"
        ? profile?.discord_avatar_url
        : null;
  const anonPrefix = (profile?.id ?? "00000000")
    .replace(/-/g, "")
    .slice(0, 8)
    .toLowerCase();
  const previewName = isAnonymous
    ? `Anonimni student #${anonPrefix.slice(0, 4).toUpperCase()}`
    : displayName.trim() || handle || "Student";
  const publicProfileHref = profile
    ? profile.is_anonymous
      ? `/u/anon-${anonPrefix}`
      : `/u/${profile.handle}`
    : null;

  if (loading) {
    return (
      <main className="flex flex-1 flex-col gap-4 px-4 pt-4 md:px-6 md:pt-7">
        <div className="h-24 animate-pulse rounded-2xl bg-[var(--surface)]" />
        <div className="h-44 animate-pulse rounded-2xl bg-[var(--surface)]" />
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col gap-6 px-4 pt-4 md:px-6 md:pt-7">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--fg)]">
            Profil
          </h1>
          <p className="mt-0.5 text-sm text-[var(--fg-muted)]">
            {!user || user.is_anonymous_auth
              ? "Anonimna sesija na ovom uređaju"
              : user.email ?? "Trajni račun aktivan"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {profile?.role === "admin" && (
            <Link
              href="/admin"
              className="rounded-full border border-[var(--q-med)]/40 px-3 py-1 font-mono-num text-xs text-[var(--q-med)]"
            >
              Admin
            </Link>
          )}
          {publicProfileHref && (
            <Link
              href={publicProfileHref}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] px-3 py-1 font-mono-num text-xs text-[var(--fg-muted)] transition hover:text-[var(--fg)]"
            >
              <span>Javni prikaz</span>
              <IconArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </header>

      {/* Two-column on desktop */}
      <div className="grid grid-cols-1 gap-7 md:grid-cols-2 md:items-start md:gap-8">
        {/* LEFT: Identity + Stats + Theme */}
        <div className="space-y-6">
          {profile && (
            <section className="space-y-4">
              <div className="flex items-center gap-3.5">
                <Avatar
                  name={previewName}
                  imageUrl={previewAvatarUrl}
                  isAnonymous={isAnonymous}
                  size="lg"
                />
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-xl font-bold leading-snug text-[var(--fg)]">
                    {previewName}
                  </h2>
                  <p className="mt-0.5 font-mono-num text-[11px] text-[var(--fg-subtle)]">
                    Razina {profile.level.level} · {profile.level.title}
                    {isAnonymous ? " · Anonimno" : ""}
                  </p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--border)]">
                    <div
                      className="accent-bg h-full rounded-full"
                      style={{ width: `${profile.level.progressPct}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Clean 3-column stat ledger */}
              <div className="grid grid-cols-3 border-y border-[var(--border)] py-3.5">
                <div>
                  <p className="font-display text-2xl font-bold tabular text-[var(--fg)]">
                    {profile.points_week}
                  </p>
                  <p className="font-mono-num text-[10px] text-[var(--fg-subtle)]">
                    Ovaj tjedan
                  </p>
                </div>
                <div>
                  <p className="font-display text-2xl font-bold tabular text-[var(--fg)]">
                    {profile.points_total}
                  </p>
                  <p className="font-mono-num text-[10px] text-[var(--fg-subtle)]">
                    Ukupno bodova
                  </p>
                </div>
                <div>
                  <p className="inline-flex items-center gap-1 font-display text-2xl font-bold tabular text-[var(--q-med)]">
                    <IconFlame className="h-4 w-4" />
                    {profile.streak_days}d
                  </p>
                  <p className="font-mono-num text-[10px] text-[var(--fg-subtle)]">
                    Niz dana
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Theme & Accent Picker */}
          <ThemePicker />

          {/* Account linking with real Google & Discord marks */}
          <section className="hairline-section space-y-3">
            <h2 className="font-display text-base font-bold text-[var(--fg)]">
              {user && !user.is_anonymous_auth
                ? "Povezani računi"
                : "Sačuvaj bodove i račun"}
            </h2>
            <p className="text-xs leading-relaxed text-[var(--fg-muted)]">
              {user && !user.is_anonymous_auth
                ? "Možeš povezati i drugi servis pa u postavkama birati profilnu sliku."
                : "Poveži Google, Discord ili email da bodovi ostanu na svim uređajima i otključaš dodavanje novih jela i pulta."}
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={providers.has("google")}
                onClick={() => connectOAuth("google")}
                className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                  providers.has("google")
                    ? "accent-pill cursor-default opacity-90"
                    : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--fg)] hover:border-[var(--brand-border)]"
                }`}
              >
                {providers.has("google") ? (
                  <IconCheck className="h-3.5 w-3.5" />
                ) : (
                  <BrandGoogle className="h-4 w-4" />
                )}
                <span>{providers.has("google") ? "Google povezan" : "Google"}</span>
              </button>

              <button
                type="button"
                disabled={providers.has("discord")}
                onClick={() => connectOAuth("discord")}
                className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                  providers.has("discord")
                    ? "accent-pill cursor-default opacity-90"
                    : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--fg)] hover:border-[var(--brand-border)]"
                }`}
              >
                {providers.has("discord") ? (
                  <IconCheck className="h-3.5 w-3.5" />
                ) : (
                  <BrandDiscord className="h-4 w-4" />
                )}
                <span>{providers.has("discord") ? "Discord povezan" : "Discord"}</span>
              </button>
            </div>

            {(!user || user.is_anonymous_auth) && (
              <form onSubmit={sendEmailLogin} className="flex gap-2">
                <input
                  type="email"
                  value={magicEmail}
                  onChange={(e) => setMagicEmail(e.target.value)}
                  placeholder="Prijava linkom na email (bez lozinke)"
                  className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:border-[var(--brand)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sendingLink || !magicEmail.includes("@")}
                  className="shrink-0 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 font-mono-num text-xs text-[var(--fg)] transition hover:border-[var(--brand-border)] disabled:opacity-40"
                >
                  Pošalji
                </button>
              </form>
            )}
          </section>
        </div>

        {/* RIGHT: Privacy, Nickname & Recent Activity */}
        <div className="space-y-6">
          {!profile && (
            <section className="hairline-section space-y-3 md:border-t-0 md:pt-0">
              <h2 className="font-display text-base font-bold text-[var(--fg)]">
                Postavke profila
              </h2>
              <p className="text-xs leading-relaxed text-[var(--fg-muted)]">
                Prijavi se putem Googlea, Discorda ili emaila, ili aktiviraj gost profil ako želiš postaviti nadimak i fakultet bez registracije.
              </p>
              <button
                type="button"
                disabled={startingGuest}
                onClick={startGuestSession}
                className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2 text-xs font-bold text-[var(--fg)] transition hover:border-[var(--brand-border)] disabled:opacity-50"
              >
                {startingGuest ? "Aktiviranje..." : "Nastavi kao gost"}
              </button>
            </section>
          )}
          {profile && (
            <form
              onSubmit={saveProfile}
              className="hairline-section space-y-4 md:border-t-0 md:pt-0"
            >
              <h2 className="font-display text-base font-bold text-[var(--fg)]">
                Privatnost i nadimak
              </h2>

              <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                <div className="flex items-center justify-between gap-3 py-3">
                  <button
                    type="button"
                    onClick={() => {
                      dirtyRef.current = true;
                      setIsAnonymous((prev) => !prev);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="text-sm font-bold text-[var(--fg)]">
                      Anonimni način
                    </p>
                    <p className="text-xs text-[var(--fg-muted)]">
                      Skriva ime i sliku na ljestvici, statistika ostaje javna.
                    </p>
                  </button>
                  <ToggleSwitch
                    checked={isAnonymous}
                    onChange={(next) => {
                      dirtyRef.current = true;
                      setIsAnonymous(next);
                    }}
                    ariaLabel="Anonimni način"
                  />
                </div>

                {isAnonymous && (
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        dirtyRef.current = true;
                        setHideFacultyWhenAnon((prev) => !prev);
                      }}
                      className="min-w-0 flex-1 text-left text-xs text-[var(--fg-muted)]"
                    >
                      Sakrij i fakultet dok sam anoniman
                    </button>
                    <ToggleSwitch
                      checked={hideFacultyWhenAnon}
                      onChange={(next) => {
                        dirtyRef.current = true;
                        setHideFacultyWhenAnon(next);
                      }}
                      ariaLabel="Sakrij i fakultet dok sam anoniman"
                      size="sm"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                    Javni nadimak
                  </span>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => {
                      dirtyRef.current = true;
                      setDisplayName(e.target.value);
                    }}
                    maxLength={32}
                    placeholder="Npr. Marko VŽ"
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:border-[var(--brand)] focus:outline-none"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                    Profilni link
                  </span>
                  <div className="flex items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                    <span className="mr-1 font-mono-num text-xs text-[var(--fg-subtle)]">
                      /u/
                    </span>
                    <input
                      type="text"
                      value={handle}
                      onChange={(e) => {
                        dirtyRef.current = true;
                        setHandle(e.target.value);
                      }}
                      maxLength={24}
                      placeholder="marko_vz"
                      className="w-full bg-transparent font-mono-num text-sm text-[var(--fg)] focus:outline-none"
                    />
                  </div>
                </label>
              </div>

              <div className="space-y-1">
                <span
                  id="profil-faculty-label"
                  className="font-mono-num text-[11px] text-[var(--fg-subtle)]"
                >
                  Fakultet
                </span>
                <CustomSelect
                  labelId="profil-faculty-label"
                  value={faculty}
                  onChange={(v) => {
                    dirtyRef.current = true;
                    setFaculty(v as Faculty | "");
                  }}
                  placeholder="Nije odabrano"
                  options={[
                    { value: "", label: "Nije odabrano" },
                    ...FACULTIES.map((f) => ({
                      value: f,
                      label: FACULTY_LABELS[f].label,
                    })),
                  ]}
                />
              </div>

              <div className="space-y-1.5">
                <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                  Profilna slika
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { key: "monogram", label: "Inicijali", enabled: true },
                      {
                        key: "google",
                        label: "Google",
                        enabled: Boolean(profile.google_avatar_url),
                      },
                      {
                        key: "discord",
                        label: "Discord",
                        enabled: Boolean(profile.discord_avatar_url),
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={!opt.enabled}
                      onClick={() => {
                        dirtyRef.current = true;
                        setAvatarSource(opt.key);
                      }}
                      className={`rounded-xl border py-2 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                        avatarSource === opt.key
                          ? "accent-pill"
                          : "border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="accent-btn w-full rounded-xl py-2.5 text-sm font-bold transition disabled:opacity-50"
              >
                {saving ? "Spremam..." : "Spremi postavke"}
              </button>
            </form>
          )}

          {recentPoints.length > 0 && (
            <section className="hairline-section space-y-2">
              <h2 className="font-display text-base font-bold text-[var(--fg)]">
                Zadnji bodovi
              </h2>
              <div className="divide-y divide-[var(--border)]">
                {recentPoints.map((pt) => (
                  <div
                    key={pt.id}
                    className="flex items-center justify-between py-2.5 text-xs"
                  >
                    <span className="text-[var(--fg-muted)]">
                      {REASON_LABELS[pt.reason] ?? pt.reason}
                    </span>
                    <span className="font-mono-num text-[var(--brand-fg)]">
                      +{pt.points}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {user && !user.is_anonymous_auth && (
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] py-2.5 text-xs text-[var(--fg-muted)] transition hover:border-[var(--q-red)] hover:text-[var(--q-red)]"
            >
              <IconLogout className="h-3.5 w-3.5" />
              <span>Odjavi trajni račun</span>
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
