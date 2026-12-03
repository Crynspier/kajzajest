import type { SupabaseClient } from "@supabase/supabase-js";
import { GPS_RULES, type GpsZone, POINTS } from "@/lib/constants";
import { getZagrebMidnightIso, getZagrebParts } from "@/lib/schedule";

/**
 * Records or reuses a recent check-in (deduped within 10 minutes) so check_ins
 * never bloats from repeated taps while still extending the 45-minute rating window.
 */
export async function recordCheckInDeduped(
  admin: SupabaseClient,
  userId: string,
  gps: { zone: GpsZone; distanceMeters: number; accuracyMeters: number },
  now = new Date()
): Promise<{ expiresAt: string; reused: boolean }> {
  const tenMinAgoIso = new Date(now.getTime() - 10 * 60_000).toISOString();
  const expiresAt = new Date(
    now.getTime() + GPS_RULES.CHECKIN_WINDOW_MINUTES * 60_000
  ).toISOString();

  const { data: recent } = await admin
    .from("check_ins")
    .select("id, expires_at")
    .eq("user_id", userId)
    .gte("created_at", tenMinAgoIso)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (recent) {
    return { expiresAt: recent.expires_at, reused: true };
  }

  await admin.from("check_ins").insert({
    user_id: userId,
    gps_zone: gps.zone,
    distance_m: gps.distanceMeters,
    accuracy_m: gps.accuracyMeters,
    expires_at: expiresAt,
  });

  return { expiresAt, reused: false };
}

export async function awardPointsWithCap(
  admin: SupabaseClient,
  userId: string,
  reason: string,
  requestedPoints: number,
  refId?: string | null
): Promise<number> {
  if (requestedPoints <= 0) return 0;

  const { zagrebDate } = getZagrebParts(new Date());
  const dayStartIso = getZagrebMidnightIso(zagrebDate);

  const { data: todayRows } = await admin
    .from("point_ledger")
    .select("points")
    .eq("user_id", userId)
    .gte("created_at", dayStartIso);

  const earnedToday = (todayRows ?? []).reduce(
    (sum, r) => sum + Number(r.points || 0),
    0
  );
  const remaining = Math.max(0, POINTS.DAILY_CAP - earnedToday);
  const granted = Math.min(requestedPoints, remaining);

  if (granted <= 0) return 0;

  await admin.from("point_ledger").insert({
    user_id: userId,
    reason,
    points: granted,
    ref_id: refId ?? null,
  });

  const { data: profile } = await admin
    .from("profiles")
    .select("points_total, points_week, streak_days, last_active_date")
    .eq("id", userId)
    .single();

  if (profile) {
    let nextStreak = profile.streak_days ?? 0;
    const lastDate = profile.last_active_date as string | null;

    if (lastDate !== zagrebDate) {
      const yesterday = getZagrebParts(new Date(Date.now() - 86_400_000)).zagrebDate;
      nextStreak = lastDate === yesterday ? nextStreak + 1 : 1;
    }

    await admin
      .from("profiles")
      .update({
        points_total: (profile.points_total ?? 0) + granted,
        points_week: (profile.points_week ?? 0) + granted,
        streak_days: nextStreak,
        last_active_date: zagrebDate,
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId);
  }

  return granted;
}

export async function ensureUserProfile(
  admin: SupabaseClient,
  user: { id: string; user_metadata?: Record<string, unknown>; identities?: Array<{ provider: string; identity_data?: Record<string, unknown> }> }
) {
  const { data: existing } = await admin
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  let googleAvatar: string | null = existing?.google_avatar_url ?? null;
  let discordAvatar: string | null = existing?.discord_avatar_url ?? null;
  let oauthDisplayName: string | null = existing?.display_name ?? null;

  for (const id of user.identities ?? []) {
    const avatar =
      (id.identity_data?.avatar_url as string | undefined) ||
      (id.identity_data?.picture as string | undefined) ||
      null;
    if (id.provider === "google" && avatar) googleAvatar = avatar;
    if (id.provider === "discord" && avatar) discordAvatar = avatar;

    if (!oauthDisplayName && (id.provider === "google" || id.provider === "discord")) {
      const candidate =
        (id.identity_data?.full_name as string | undefined) ||
        (id.identity_data?.name as string | undefined) ||
        (id.identity_data?.global_name as string | undefined) ||
        null;
      if (candidate?.trim()) {
        oauthDisplayName = candidate.trim().slice(0, 32);
      }
    }
  }

  if (existing) {
    // Untouched freshly-triggered profile from legacy SQL trigger (created_at === updated_at):
    // ensure Anonymous mode starts OFF until the user explicitly opts in on /profil.
    const isUntouchedLegacyAnon =
      existing.is_anonymous === true &&
      existing.created_at &&
      existing.updated_at &&
      existing.created_at === existing.updated_at;

    const needsUpdate =
      googleAvatar !== existing.google_avatar_url ||
      discordAvatar !== existing.discord_avatar_url ||
      oauthDisplayName !== existing.display_name ||
      isUntouchedLegacyAnon;

    if (needsUpdate) {
      const nextSource =
        existing.avatar_source === "monogram" && (googleAvatar || discordAvatar)
          ? googleAvatar
            ? "google"
            : "discord"
          : existing.avatar_source;
      const patch: Record<string, unknown> = {
        google_avatar_url: googleAvatar,
        discord_avatar_url: discordAvatar,
        display_name: oauthDisplayName,
        avatar_source: nextSource,
        updated_at: new Date().toISOString(),
      };
      if (isUntouchedLegacyAnon) {
        patch.is_anonymous = false;
      }
      const { data: updated } = await admin
        .from("profiles")
        .update(patch)
        .eq("id", user.id)
        .select("*")
        .single();
      return updated ?? existing;
    }
    return existing;
  }

  const suffix = user.id.replace(/-/g, "").slice(0, 6);
  const { data: created } = await admin
    .from("profiles")
    .insert({
      id: user.id,
      handle: `student_${suffix}`,
      display_name: oauthDisplayName,
      google_avatar_url: googleAvatar,
      discord_avatar_url: discordAvatar,
      avatar_source: googleAvatar ? "google" : discordAvatar ? "discord" : "monogram",
      is_anonymous: false,
    })
    .select("*")
    .single();

  return created;
}
