import { NextResponse } from "next/server";
import { getCurrentWeekDays, getZagrebMidnightIso, getZagrebParts } from "@/lib/schedule";
import { checkRateLimit, getClientIp } from "@/lib/server/rateLimit";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`me-state:${ip}`, 30, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Previše zahtjeva. Pokušaj ponovno za par sekundi." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        {
          checkIn: { active: false },
          isRegistered: false,
          userRatings: {},
          userVotes: {},
        },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    const admin = createSupabaseAdminClient();
    const db = admin ?? supabase;
    const now = new Date();
    const { zagrebDate } = getZagrebParts(now);
    const weekSlots = getCurrentWeekDays(zagrebDate);
    const weekStartIso = getZagrebMidnightIso(weekSlots[0].date);

    const isRegistered = Boolean(
      !user.is_anonymous &&
        ((user.identities ?? []).length > 0 || Boolean(user.email))
    );

    const [ciRes, ratingsRes, votesRes] = await Promise.all([
      db
        .from("check_ins")
        .select("gps_zone, expires_at")
        .eq("user_id", user.id)
        .gt("expires_at", now.toISOString())
        .order("expires_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      db
        .from("dish_ratings")
        .select("entry_id, stars")
        .eq("user_id", user.id)
        .gte("created_at", weekStartIso),
      db
        .from("dish_status_votes")
        .select("entry_id, vote, created_at")
        .eq("user_id", user.id)
        .gte("created_at", weekStartIso)
        .order("created_at", { ascending: true }),
    ]);

    const checkIn = ciRes.data
      ? {
          active: true,
          zone: ciRes.data.gps_zone,
          expires_at: ciRes.data.expires_at,
        }
      : { active: false };

    const userRatings: Record<string, number> = {};
    for (const r of ratingsRes.data ?? []) {
      userRatings[r.entry_id] = r.stars;
    }

    const userVotes: Record<string, "available" | "low" | "sold_out"> = {};
    for (const v of votesRes.data ?? []) {
      userVotes[v.entry_id] = v.vote as "available" | "low" | "sold_out";
    }

    return NextResponse.json(
      { checkIn, isRegistered, userRatings, userVotes },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("GET /api/me-state failed:", err);
    return NextResponse.json(
      {
        checkIn: { active: false },
        isRegistered: false,
        userRatings: {},
        userVotes: {},
      },
      { status: 500 }
    );
  }
}
