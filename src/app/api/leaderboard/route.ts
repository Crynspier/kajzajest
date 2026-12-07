import { NextResponse } from "next/server";
import { getUserLevel } from "@/lib/algorithms";
import { FACULTIES, type Faculty } from "@/lib/constants";
import {
  createSupabaseAdminClient,
  createSupabasePublicClient,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const CACHE_HEADERS = {
  "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=60",
  "Vercel-CDN-Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
};

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const period = url.searchParams.get("period") === "all" ? "all" : "week";
    const faculty = url.searchParams.get("faculty") ?? "all";

    const admin = createSupabaseAdminClient();
    const db = admin ?? createSupabasePublicClient();

    let query = db
      .from("public_profiles")
      .select(
        "id, handle, public_name, public_avatar_url, public_avatar_source, public_faculty, is_anonymous, points_total, points_week, reports_total, reports_accurate, accuracy_pct, streak_days"
      )
      .gt(period === "week" ? "points_week" : "reports_total", 0)
      .order(period === "week" ? "points_week" : "points_total", {
        ascending: false,
      })
      .order("points_total", { ascending: false })
      .limit(50);

    const emptySummary = (): Record<Faculty, number> => ({
      foi: 0,
      sjever: 0,
      gfv: 0,
      ttf: 0,
      other: 0,
    });

    if ((FACULTIES as readonly string[]).includes(faculty)) {
      query = query.eq("public_faculty", faculty);
    }

    const [{ data: rows, error }, { data: facultyRows }] = await Promise.all([
      query,
      db
        .from("public_profiles")
        .select("public_faculty, points_week, points_total")
        .not("public_faculty", "is", null),
    ]);

    if (error) {
      return NextResponse.json({ entries: [], facultySummary: emptySummary() });
    }

    const facultySummary = emptySummary();
    for (const r of facultyRows ?? []) {
      const key = r.public_faculty as Faculty;
      if (key in facultySummary) {
        facultySummary[key] += period === "week" ? r.points_week : r.points_total;
      }
    }

    const entries = (rows ?? []).map((row, idx) => {
      const anonPrefix = String(row.id ?? "").replace(/-/g, "").slice(0, 8).toLowerCase();
      const maskedHandle = row.is_anonymous ? `anon-${anonPrefix}` : row.handle;
      const maskedName = row.is_anonymous
        ? `Anonimni student #${anonPrefix.slice(0, 4).toUpperCase()}`
        : row.public_name;

      return {
        ...row,
        handle: maskedHandle,
        public_name: maskedName,
        rank: idx + 1,
        level: getUserLevel(row.points_total),
      };
    });

    return NextResponse.json(
      { period, faculty, entries, facultySummary },
      { headers: CACHE_HEADERS }
    );
  } catch (err) {
    console.error("GET /api/leaderboard failed:", err);
    return NextResponse.json(
      { error: "Nije moguće učitati ljestvicu." },
      { status: 500 }
    );
  }
}
