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

export async function GET(
  _request: Request,
  context: { params: Promise<{ handle: string }> }
) {
  try {
    const { handle } = await context.params;
    const admin = createSupabaseAdminClient();
    const db = admin ?? createSupabasePublicClient();

    const { data: profile } = await db
      .from("public_profiles")
      .select("*")
      .eq("handle", handle.toLowerCase())
      .maybeSingle();

    if (!profile) {
      return NextResponse.json({ error: "Profil nije pronađen." }, { status: 404 });
    }

    // Compute current weekly rank
    const { count: higherWeek } = await db
      .from("public_profiles")
      .select("id", { count: "exact", head: true })
      .gt("points_week", profile.points_week);

    return NextResponse.json(
      {
        profile: {
          ...profile,
          weekly_rank: (higherWeek ?? 0) + 1,
          level: getUserLevel(profile.points_total ?? 0),
        },
      },
      { headers: CACHE_HEADERS }
    );
  } catch (err) {
    console.error("GET /api/profile/[handle] failed:", err);
    return NextResponse.json({ error: "Greška pri učitavanju profila." }, { status: 500 });
  }
}
