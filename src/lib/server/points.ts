import type { SupabaseClient } from "@supabase/supabase-js";
import { POINTS } from "@/lib/constants";
import { getZagrebParts } from "@/lib/schedule";

export async function awardPointsWithCap(
  admin: SupabaseClient,
  userId: string,
  reason: string,
  requestedPoints: number,
  refId?: string | null
): Promise<number> {
  if (requestedPoints <= 0) return 0;

  const { zagrebDate } = getZagrebParts(new Date());
  const dayStartIso = `${zagrebDate}T00:00:00+01:00`;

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

  for (const id of user.identities ?? []) {
    const avatar =
      (id.identity_data?.avatar_url as string | undefined) ||
      (id.identity_data?.picture as string | undefined) ||
      null;
    if (id.provider === "google" && avatar) googleAvatar = avatar;
    if (id.provider === "discord" && avatar) discordAvatar = avatar;
  }

  if (existing) {
    if (
      googleAvatar !== existing.google_avatar_url ||
      discordAvatar !== existing.discord_avatar_url
    ) {
      const nextSource =
        existing.avatar_source === "monogram" && (googleAvatar || discordAvatar)
          ? googleAvatar
            ? "google"
            : "discord"
          : existing.avatar_source;
      const { data: updated } = await admin
        .from("profiles")
        .update({
          google_avatar_url: googleAvatar,
          discord_avatar_url: discordAvatar,
          avatar_source: nextSource,
          updated_at: new Date().toISOString(),
        })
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
      google_avatar_url: googleAvatar,
      discord_avatar_url: discordAvatar,
      avatar_source: googleAvatar ? "google" : discordAvatar ? "discord" : "monogram",
      is_anonymous: true,
    })
    .select("*")
    .single();

  return created;
}
