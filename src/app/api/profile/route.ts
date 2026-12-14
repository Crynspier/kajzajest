import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserLevel } from "@/lib/algorithms";
import { FACULTIES } from "@/lib/constants";
import { RESERVED_HANDLES, sanitizeUserText } from "@/lib/sanitize";
import { ensureUserProfile } from "@/lib/server/points";
import { checkRateLimit, getClientIp } from "@/lib/server/rateLimit";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function normalizeHandle(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replaceAll("č", "c")
    .replaceAll("ć", "c")
    .replaceAll("ž", "z")
    .replaceAll("š", "s")
    .replaceAll("đ", "d")
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);
}

const UpdateProfileSchema = z.object({
  display_name: z
    .string()
    .transform((v) => sanitizeUserText(v, 32))
    .nullable()
    .optional(),
  handle: z
    .string()
    .transform(normalizeHandle)
    .refine(
      (v) => /^[a-z0-9_]{3,24}$/.test(v),
      "Profilni link (@handle) mora imati najmanje 3 slova ili broja."
    )
    .refine(
      (v) => !RESERVED_HANDLES.has(v),
      "Taj profilni link je rezerviran."
    )
    .optional(),
  faculty: z.enum(FACULTIES).nullable().optional(),
  is_anonymous: z.boolean().optional(),
  hide_faculty_when_anon: z.boolean().optional(),
  avatar_source: z.enum(["google", "discord", "monogram"]).optional(),
});

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ user: null, profile: null });
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({
        user: {
          id: user.id,
          is_anonymous_auth: user.is_anonymous ?? false,
          email: user.email ?? null,
          providers: (user.identities ?? []).map((i) => i.provider),
        },
        profile: null,
        serviceConfigured: false,
      });
    }

    const [profile, { data: recentPoints }] = await Promise.all([
      ensureUserProfile(admin, user),
      admin
        .from("point_ledger")
        .select("id, reason, points, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(12),
    ]);

    // Strip hidden trust_score before returning to client
    const safeProfile = profile
      ? {
          id: profile.id,
          handle: profile.handle,
          display_name: profile.display_name,
          avatar_source: profile.avatar_source,
          google_avatar_url: profile.google_avatar_url,
          discord_avatar_url: profile.discord_avatar_url,
          faculty: profile.faculty,
          is_anonymous: profile.is_anonymous,
          hide_faculty_when_anon: profile.hide_faculty_when_anon,
          points_total: profile.points_total,
          points_week: profile.points_week,
          reports_total: profile.reports_total,
          reports_accurate: profile.reports_accurate,
          streak_days: profile.streak_days,
          role: profile.role,
          created_at: profile.created_at,
          level: getUserLevel(profile.points_total ?? 0),
        }
      : null;

    return NextResponse.json({
      user: {
        id: user.id,
        is_anonymous_auth: user.is_anonymous ?? false,
        email: user.email ?? null,
        providers: (user.identities ?? []).map((i) => i.provider),
      },
      profile: safeProfile,
      recentPoints: recentPoints ?? [],
      serviceConfigured: true,
    });
  } catch (err) {
    console.error("GET /api/profile failed:", err);
    return NextResponse.json({ error: "Greška pri učitavanju profila." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const ip = getClientIp(request);
    const ipRl = checkRateLimit(`profile-ip:${ip}`, 12, 5 * 60_000);
    if (!ipRl.allowed) {
      return NextResponse.json(
        { error: "Previše izmjena profila u kratkom vremenu. Pokušaj malo kasnije." },
        { status: 429, headers: { "Retry-After": String(ipRl.retryAfterSec) } }
      );
    }

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Nisi prijavljen." }, { status: 401 });
    }

    const userRl = checkRateLimit(`profile-user:${user.id}`, 8, 5 * 60_000);
    if (!userRl.allowed) {
      return NextResponse.json(
        { error: "Pričekaj minutu prije iduće izmjene profila." },
        { status: 429, headers: { "Retry-After": String(userRl.retryAfterSec) } }
      );
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json(
        { error: "Server nije spojen na Supabase." },
        { status: 503 }
      );
    }

    const parsed = UpdateProfileSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Neispravni podaci profila." },
        { status: 400 }
      );
    }

    const current = await ensureUserProfile(admin, user);
    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (parsed.data.display_name !== undefined) {
      patch.display_name = parsed.data.display_name || null;
    }
    if (parsed.data.handle !== undefined) {
      patch.handle = parsed.data.handle;
    }
    if (parsed.data.faculty !== undefined) {
      patch.faculty = parsed.data.faculty;
    }
    if (parsed.data.is_anonymous !== undefined) {
      patch.is_anonymous = parsed.data.is_anonymous;
    }
    if (parsed.data.hide_faculty_when_anon !== undefined) {
      patch.hide_faculty_when_anon = parsed.data.hide_faculty_when_anon;
    }
    if (parsed.data.avatar_source !== undefined) {
      if (parsed.data.avatar_source === "google" && !current?.google_avatar_url) {
        return NextResponse.json(
          { error: "Prvo poveži Google račun da bi koristio Google sliku." },
          { status: 400 }
        );
      }
      if (parsed.data.avatar_source === "discord" && !current?.discord_avatar_url) {
        return NextResponse.json(
          { error: "Prvo poveži Discord račun da bi koristio Discord sliku." },
          { status: 400 }
        );
      }
      patch.avatar_source = parsed.data.avatar_source;
    }

    const { data: updated, error } = await admin
      .from("profiles")
      .update(patch)
      .eq("id", user.id)
      .select(
        "id, handle, display_name, avatar_source, google_avatar_url, discord_avatar_url, faculty, is_anonymous, hide_faculty_when_anon, points_total, points_week, reports_total, reports_accurate, streak_days, role"
      )
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "Taj korisnički handle je već zauzet." },
          { status: 409 }
        );
      }
      throw error;
    }

    return NextResponse.json({
      ok: true,
      profile: {
        ...updated,
        level: getUserLevel(updated.points_total ?? 0),
      },
    });
  } catch (err) {
    console.error("PATCH /api/profile failed:", err);
    return NextResponse.json(
      { error: "Nije moguće spremiti promjene profila." },
      { status: 500 }
    );
  }
}
