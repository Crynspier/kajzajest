"use client";

import {
  Check,
  ExternalLink,
  Flame,
  Link2,
  Lock,
  LogOut,
  Mail,
  Shield,
  UserCheck,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Avatar } from "@/components/Avatar";
import { ThemePicker } from "@/components/ThemePicker";
import { FACULTY_LABELS, type Faculty } from "@/lib/constants";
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
  first_dish_confirmed: "Prvi prijavio jelo/pult (potvrđeno)",
  dish_confirmed: "Potvrđen status jela",
  dish_rating: "Dnevna ocjena jela",
  daily_streak: "Dnevni niz",
};

export default function ProfilPage() {
  const { toast, authReady, getTurnstileToken } = useApp();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [profile, setProfile] = useState<ProfilePayload | null>(null);
  const [recentPoints, setRecentPoints] = useState<PointEntry[]>([]);

  // Form states
  const [displayName, setDisplayName] = useState("");
  const [handle, setHandle] = useState("");
  const [faculty, setFaculty] = useState<Faculty | "">("");
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [hideFacultyWhenAnon, setHideFacultyWhenAnon] = useState(false);
  const [avatarSource, setAvatarSource] = useState<"google" | "discord" | "monogram">("monogram");

  // Magic link state
  const [magicEmail, setMagicEmail] = useState("");
  const [sendingLink, setSendingLink] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/profile", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setUser(data.user ?? null);
      setRecentPoints(data.recentPoints ?? []);
      if (data.profile) {
        const p: ProfilePayload = data.profile;
        setProfile(p);
        setDisplayName(p.display_name ?? "");
        setHandle(p.handle);
        setFaculty(p.faculty ?? "");
        setIsAnonymous(p.is_anonymous);
        setHideFacultyWhenAnon(p.hide_faculty_when_anon);
        setAvatarSource(p.avatar_source);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;

    // Handle OAuth identity_already_exists seamlessly by signing into the existing permanent account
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

      // Clean URL hash/query
      window.history.replaceState({}, "", "/profil");

      if (pendingProvider && !alreadyRetried) {
        window.sessionStorage.setItem("kajzajest_oauth_retried", "1");
        const supabase = createSupabaseBrowserClient();
        toast(
          "Račun već postoji — prijavljujem te na tvoj postojeći profil...",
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
        "Taj Google/Discord račun već je povezan s postojećim profilom. Odjavi trenutni ili se prijavi direktno.",
        "error"
      );
    } else if (errCode) {
      window.history.replaceState({}, "", "/profil");
      toast(`Greška kod prijave (${errCode}). Pokušaj ponovno.`, "error");
    } else {
      window.sessionStorage.removeItem("kajzajest_pending_oauth");
      window.sessionStorage.removeItem("kajzajest_oauth_retried");
    }

    loadProfile();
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
      setProfile(data.profile);
      setHandle(data.profile.handle);
      setDisplayName(data.profile.display_name ?? "");
      toast("Postavke profila spremljene!", "success");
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

    // Use linkIdentity ONLY when upgrading an anonymous session that actually has saved progress,
    // OR when a permanent user is adding a secondary OAuth provider (e.g. Discord on top of Google).
    // For fresh anonymous guests with 0 points, signInWithOAuth works cleanly for BOTH new & returning users!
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

  async function sendMagicLink(e: React.FormEvent) {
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
            "Link za potvrdu poslan na email! Klikni ga da trajno spremiš svoj trenutni napredak.",
            "success"
          );
          setMagicEmail("");
          return;
        }
        // If this email already belongs to an existing permanent account, sign in with OTP
        // so the user recovers all their saved progress seamlessly!
        const msg = error.message.toLowerCase();
        if (msg.includes("already") || msg.includes("registered") || msg.includes("exists")) {
          const { error: otpErr } = await supabase.auth.signInWithOtp({
            email: magicEmail.trim(),
            options: { emailRedirectTo: redirectTo, captchaToken },
          });
          if (otpErr) {
            toast(otpErr.message, "error");
            return;
          }
          toast(
            "Taj email već ima profil — poslali smo magic link za prijavu na tvoj postojeći račun (sav napredak je sačuvan)!",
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
      toast("Magic link poslan na email! Prijavom zadržavaš sav dosadašnji napredak.", "success");
      setMagicEmail("");
    } finally {
      setSendingLink(false);
    }
  }

  async function handleSignOut() {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    const captchaToken = (await getTurnstileToken()) ?? undefined;
    await supabase.auth
      .signInAnonymously(captchaToken ? { options: { captchaToken } } : undefined)
      .catch(() => {});
    toast("Odjavljen si. Nastavljaš kao anonimni gost.", "info");
    await loadProfile();
  }

  const providers = new Set(user?.providers ?? []);
  const previewAvatarUrl =
    avatarSource === "google"
      ? profile?.google_avatar_url
      : avatarSource === "discord"
        ? profile?.discord_avatar_url
        : null;
  const previewName = isAnonymous
    ? `Anonimni student #${(profile?.handle ?? "0000").slice(-4).toUpperCase()}`
    : displayName.trim() || handle || "Student";

  if (loading) {
    return (
      <main className="flex flex-1 flex-col gap-3 px-4 pt-4">
        <div className="h-28 animate-pulse rounded-2xl bg-[#111114]" />
        <div className="h-56 animate-pulse rounded-2xl bg-[#111114]" />
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col gap-4 px-4 pt-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-white">
            Moj profil
          </h1>
          <p className="text-xs text-zinc-500">
            {user?.is_anonymous_auth
              ? "Anonimna sesija na ovom uređaju"
              : user?.email ?? "Trajni profil aktivan"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {profile?.role === "admin" && (
            <Link
              href="/admin"
              className="inline-flex items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300"
            >
              <Shield className="h-3.5 w-3.5" />
              Admin
            </Link>
          )}
          {profile && (
            <Link
              href={`/u/${profile.handle}`}
              className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#141418] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-white"
            >
              Javni prikaz
              <ExternalLink className="h-3 w-3" />
            </Link>
          )}
        </div>
      </header>

      {/* Profile Overview & Level Card */}
      {profile && (
        <section className="surface-card p-4">
          <div className="flex items-center gap-3.5">
            <Avatar
              name={previewName}
              imageUrl={previewAvatarUrl}
              isAnonymous={isAnonymous}
              size="lg"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-base font-semibold text-white">
                  {previewName}
                </h2>
                {isAnonymous && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-zinc-400">
                    <Lock className="h-2.5 w-2.5" />
                    Anonimno
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400">
                Razina {profile.level.level} • {profile.level.title}
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  className="accent-bg h-full rounded-full"
                  style={{ width: `${profile.level.progressPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-3.5 text-center">
            <div>
              <p className="font-mono-num text-base font-semibold text-white">
                {profile.points_week}
              </p>
              <p className="text-[11px] text-zinc-500">Ovaj tjedan</p>
            </div>
            <div>
              <p className="font-mono-num text-base font-semibold text-white">
                {profile.points_total}
              </p>
              <p className="text-[11px] text-zinc-500">Ukupno bodova</p>
            </div>
            <div>
              <p className="inline-flex items-center justify-center gap-1 font-mono-num text-base font-semibold text-amber-300">
                <Flame className="h-4 w-4" />
                {profile.streak_days}d
              </p>
              <p className="text-[11px] text-zinc-500">Niz dana</p>
            </div>
          </div>
        </section>
      )}

      {/* Custom Accent & Surface Theme Picker */}
      <ThemePicker />

      {/* Permanent Profile & Multi-Provider Linking (Option C) */}
      <section className="surface-card space-y-3 p-4">
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 accent-text" />
          <h2 className="text-sm font-semibold text-white">
            Trajni profil i povezivanje računa
          </h2>
        </div>
        <p className="text-xs text-zinc-400">
          Poveži Google, Discord ili email kako bi trajno sačuvao bodove na svim uređajima i preuzeo profilnu sliku (možeš povezati i oba pa birati sliku).
        </p>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => connectOAuth("google")}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
              providers.has("google")
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-white/12 bg-[#16161B] text-white hover:bg-[#1E1E25]"
            }`}
          >
            {providers.has("google") && <Check className="h-3.5 w-3.5" />}
            {providers.has("google") ? "Google povezan" : "Poveži Google"}
          </button>

          <button
            type="button"
            onClick={() => connectOAuth("discord")}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
              providers.has("discord")
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-white/12 bg-[#16161B] text-white hover:bg-[#1E1E25]"
            }`}
          >
            {providers.has("discord") && <Check className="h-3.5 w-3.5" />}
            {providers.has("discord") ? "Discord povezan" : "Poveži Discord"}
          </button>
        </div>

        {/* Email Magic Link */}
        <form onSubmit={sendMagicLink} className="flex gap-2 pt-1">
          <div className="relative flex-1">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="email"
              value={magicEmail}
              onChange={(e) => setMagicEmail(e.target.value)}
              placeholder="Email za magic link (bez lozinke)"
              className="w-full rounded-xl border border-white/10 bg-[#09090B] py-2 pl-8 pr-3 text-xs text-white placeholder:text-zinc-600 focus:border-[#3F8F5C] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={sendingLink || !magicEmail.includes("@")}
            className="shrink-0 rounded-xl border border-white/12 bg-[#18181E] px-3 py-2 text-xs font-medium text-zinc-200 transition hover:bg-[#22222A] disabled:opacity-50"
          >
            Pošalji
          </button>
        </form>
      </section>

      {/* Profile Settings & Privacy Form */}
      {profile && (
        <form onSubmit={saveProfile} className="surface-card space-y-4 p-4">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 accent-text" />
            <h2 className="text-sm font-semibold text-white">
              Privatnost, nadimak i profilna slika
            </h2>
          </div>

          {/* Anonymity toggles */}
          <div className="space-y-2 rounded-xl border border-white/[0.06] bg-[#0D0D10] p-3">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-zinc-100">Anonimni način</p>
                <p className="text-[11px] text-zinc-500">
                  Skriva tvoje ime i sliku na ljestvici i profilu; statistika ostaje javna.
                </p>
              </div>
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
                className="h-4 w-4 accent-[#3F8F5C]"
              />
            </label>

            {isAnonymous && (
              <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-white/[0.06] pt-2">
                <p className="text-xs text-zinc-400">Sakrij i faks dok sam anoniman</p>
                <input
                  type="checkbox"
                  checked={hideFacultyWhenAnon}
                  onChange={(e) => setHideFacultyWhenAnon(e.target.checked)}
                  className="h-4 w-4 accent-[#3F8F5C]"
                />
              </label>
            )}
          </div>

          {/* Nickname & Handle */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="text-xs text-zinc-400">Javni nadimak (ime na ljestvici)</span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={32}
                placeholder="Npr. Leon Zjakić ili Marko VŽ"
                className="w-full rounded-xl border border-white/10 bg-[#09090B] px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:border-[#3F8F5C] focus:outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-zinc-400">Profilni link (/u/...)</span>
              <div className="flex items-center rounded-xl border border-white/10 bg-[#09090B] px-3 py-2">
                <span className="mr-1 font-mono text-xs text-zinc-500">/u/</span>
                <input
                  type="text"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  maxLength={24}
                  placeholder="leon_zjakic"
                  className="w-full bg-transparent font-mono text-sm text-white focus:outline-none"
                />
              </div>
            </label>
          </div>

          {/* Faculty */}
          <div className="space-y-1.5">
            <span className="text-xs text-zinc-400">Fakultet</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(["foi", "sjever", "other"] as Faculty[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFaculty(faculty === f ? "" : f)}
                  className={`rounded-xl border py-2 text-xs font-medium transition ${
                    faculty === f
                      ? "accent-pill"
                      : "border-white/10 bg-[#0D0D10] text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {FACULTY_LABELS[f].short}
                </button>
              ))}
            </div>
          </div>

          {/* Avatar source switcher (Google / Discord / Monogram) */}
          <div className="space-y-1.5">
            <span className="text-xs text-zinc-400">Izvor profilne slike</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { key: "monogram", label: "Inicijali", enabled: true },
                  {
                    key: "google",
                    label: "Google slika",
                    enabled: Boolean(profile.google_avatar_url),
                  },
                  {
                    key: "discord",
                    label: "Discord slika",
                    enabled: Boolean(profile.discord_avatar_url),
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  disabled={!opt.enabled}
                  onClick={() => setAvatarSource(opt.key)}
                  className={`rounded-xl border py-2 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                    avatarSource === opt.key
                      ? "accent-pill"
                      : "border-white/10 bg-[#0D0D10] text-zinc-300"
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
            className="accent-btn w-full rounded-xl py-2.5 text-sm font-semibold transition disabled:opacity-50"
          >
            {saving ? "Spremam..." : "Spremi postavke"}
          </button>
        </form>
      )}

      {/* Recent Points Activity */}
      {recentPoints.length > 0 && (
        <section className="surface-card space-y-2 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Zadnji bodovi
          </h2>
          <div className="divide-y divide-white/[0.06]">
            {recentPoints.map((pt) => (
              <div
                key={pt.id}
                className="flex items-center justify-between py-2 text-xs"
              >
                <span className="text-zinc-300">
                  {REASON_LABELS[pt.reason] ?? pt.reason}
                </span>
                <span className="font-mono-num font-semibold text-[#6EE7B7]">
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
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#111114] py-2.5 text-xs font-medium text-zinc-400 transition hover:border-red-500/30 hover:text-red-300"
        >
          <LogOut className="h-3.5 w-3.5" />
          Odjavi trajni račun
        </button>
      )}
    </main>
  );
}
