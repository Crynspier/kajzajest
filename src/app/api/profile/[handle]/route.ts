import { NextResponse } from "next/server";
import { getUserLevel } from "@/lib/algorithms";
import {
  createSupabaseAdminClient,
  createSupabasePublicClient,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const CACHE_HEADERS = {
  "Cache-Control": "public, max-age=0, s-maxage=20, stale-while-revalidate=60",
  "Vercel-CDN-Cache-Control": "public, s-maxage=20, stale-while-revalidate=60",
};

const ANON_HANDLE_RE = /^anon-([0-9a-f]{8})$/i;

export async function GET(
  _request: Request,
  context: { params: Promise<{ handle: string }> }
) {
  try {
    const { handle } = await context.params;
    const rawHandle = handle.trim().toLowerCase();
    const admin = createSupabaseAdminClient();
    const db = admin ?? createSupabasePublicClient();

    const anonMatch = ANON_HANDLE_RE.exec(rawHandle);
    let profile: Record<string, unknown> | null = null;

    if (anonMatch) {
      const hex8 = anonMatch[1].toLowerCase();
      const minUuid = `${hex8}-0000-0000-0000-000000000000`;
      const maxUuid = `${hex8}-ffff-ffff-ffff-ffffffffffff`;
      const { data } = await db
        .from("public_profiles")
        .select("*")
        .eq("is_anonymous", true)
        .gte("id", minUuid)
        .lte("id", maxUuid)
        .limit(1)
        .maybeSingle();
      profile = data;
    } else {
      const { data } = await db
        .from("public_profiles")
        .select("*")
        .eq("handle", rawHandle)
        .maybeSingle();

      // Never allow probing a user's real handle when they turned on Anonymous mode
      if (data && data.is_anonymous) {
        return NextResponse.json(
          { error: "Profil nije pronađen." },
          { status: 404 }
        );
      }
      profile = data;
    }

    if (!profile) {
      return NextResponse.json({ error: "Profil nije pronađen." }, { status: 404 });
    }

    const pointsWeek = Number(profile.points_week ?? 0);
    const pointsTotal = Number(profile.points_total ?? 0);
    const isAnon = Boolean(profile.is_anonymous);
    const anonPrefix = String(profile.id ?? "")
      .replace(/-/g, "")
      .slice(0, 8)
      .toLowerCase();

    // Compute current weekly rank
    const { count: higherWeek } = await db
      .from("public_profiles")
      .select("id", { count: "exact", head: true })
      .gt("points_week", pointsWeek);

    return NextResponse.json(
      {
        profile: {
          ...profile,
          handle: isAnon ? `anon-${anonPrefix}` : profile.handle,
          public_name: isAnon
            ? `Anonimni student #${anonPrefix.slice(0, 4).toUpperCase()}`
            : profile.public_name,
          weekly_rank: (higherWeek ?? 0) + 1,
          level: getUserLevel(pointsTotal),
        },
      },
      { headers: CACHE_HEADERS }
    );
  } catch (err) {
    console.error("GET /api/profile/[handle] failed:", err);
    return NextResponse.json(
      { error: "Greška pri učitavanju profila." },
      { status: 500 }
    );
  }
}
