import { NextResponse } from "next/server";
import { z } from "zod";
import { classifyGpsZone } from "@/lib/algorithms";
import { MENZA_COORDS, POINTS } from "@/lib/constants";
import { getZagrebMidnightIso, getZagrebParts } from "@/lib/schedule";
import {
  awardPointsWithCap,
  ensureUserProfile,
  recordCheckInDeduped,
} from "@/lib/server/points";
import { checkRateLimit, getClientIp } from "@/lib/server/rateLimit";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";

const RateSchema = z.object({
  entry_id: z.string().uuid(),
  stars: z.number().int().min(1).max(5),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  accuracy: z.number().min(0).max(10000).optional(),
  devSimulate: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const ipRl = checkRateLimit(`rate-ip:${ip}`, 80, 15 * 60_000);
    if (!ipRl.allowed) {
      return NextResponse.json(
        { error: "Previše zahtjeva s ove mreže. Pokušaj malo kasnije." },
        { status: 429, headers: { "Retry-After": String(ipRl.retryAfterSec) } }
      );
    }

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Sesija nije pronađena." },
        { status: 401 }
      );
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json(
        { error: "Server nije spojen na Supabase." },
        { status: 503 }
      );
    }

    const parsed = RateSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Neispravna ocjena." }, { status: 400 });
    }

    const { entry_id, stars, lat, lng, accuracy, devSimulate } = parsed.data;
    const now = new Date();

    await ensureUserProfile(admin, user);

    // Check active 45-minute check-in first (allows rating right after leaving menza)
    const { data: activeCheckIn } = await admin
      .from("check_ins")
      .select("id, expires_at")
      .eq("user_id", user.id)
      .gt("expires_at", now.toISOString())
      .limit(1)
      .maybeSingle();

    if (!activeCheckIn) {
      const allowDevBypass =
        process.env.NODE_ENV !== "production" &&
        process.env.NEXT_PUBLIC_DEV_BYPASS_GPS === "true" &&
        devSimulate === true;

      const checkLat = allowDevBypass ? MENZA_COORDS.lat : lat;
      const checkLng = allowDevBypass ? MENZA_COORDS.lng : lng;
      const checkAcc = allowDevBypass ? 15 : (accuracy ?? 999);

      if (checkLat === undefined || checkLng === undefined) {
        return NextResponse.json(
          {
            error:
              "Za ocjenu jela potrebna je potvrda lokacije u menzi (vrijedi 45 minuta nakon check-ina).",
            needsCheckIn: true,
          },
          { status: 403 }
        );
      }

      const gps = classifyGpsZone(checkLat, checkLng, checkAcc);
      if (!gps.allowed) {
        return NextResponse.json(
          {
            error:
              "Ocjenjivanje jela dostupno je samo studentima koji su bili u menzi/domu unutar zadnjih 45 minuta.",
            needsCheckIn: true,
          },
          { status: 403 }
        );
      }

      await recordCheckInDeduped(admin, user.id, gps, now);
    }

    const { data: entry } = await admin
      .from("daily_menu_entries")
      .select("id, dish_id")
      .eq("id", entry_id)
      .single();

    if (!entry) {
      return NextResponse.json({ error: "Jelo nije pronađeno." }, { status: 404 });
    }

    const { data: existingRating } = await admin
      .from("dish_ratings")
      .select("id, updated_at")
      .eq("entry_id", entry_id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (existingRating?.updated_at) {
      const ageSec = Math.floor(
        (now.getTime() - new Date(existingRating.updated_at).getTime()) / 1000
      );
      if (ageSec < 45) {
        const waitSec = Math.max(1, 45 - ageSec);
        return NextResponse.json(
          { error: `Ocjenu ovog jela možeš promijeniti tek za ${waitSec} s.` },
          { status: 429 }
        );
      }
    }

    await admin.from("dish_ratings").upsert(
      {
        entry_id,
        user_id: user.id,
        stars,
        updated_at: now.toISOString(),
      },
      { onConflict: "entry_id,user_id" }
    );

    // Recalculate today's avg rating on daily_menu_entries
    const { data: entryRatings } = await admin
      .from("dish_ratings")
      .select("stars")
      .eq("entry_id", entry_id);

    const todayCount = (entryRatings ?? []).length;
    const todayAvg =
      todayCount > 0
        ? Number(
            (
              (entryRatings ?? []).reduce((s, r) => s + r.stars, 0) / todayCount
            ).toFixed(2)
          )
        : 0;

    await admin
      .from("daily_menu_entries")
      .update({
        today_rating_avg: todayAvg,
        today_rating_count: todayCount,
      })
      .eq("id", entry_id);

    // Recalculate historical avg rating on dish_catalog across all entries for this dish
    const { data: allDishEntries } = await admin
      .from("daily_menu_entries")
      .select("today_rating_avg, today_rating_count")
      .eq("dish_id", entry.dish_id)
      .gt("today_rating_count", 0);

    let histWeightedSum = 0;
    let histCount = 0;
    for (const e of allDishEntries ?? []) {
      histWeightedSum += Number(e.today_rating_avg) * Number(e.today_rating_count);
      histCount += Number(e.today_rating_count);
    }

    if (histCount > 0) {
      await admin
        .from("dish_catalog")
        .update({
          historical_avg_rating: Number((histWeightedSum / histCount).toFixed(2)),
          historical_rating_count: histCount,
        })
        .eq("id", entry.dish_id);
    }

    // Award points only for first time rating this entry, max 3 dishes/day
    let pointsAwarded = 0;
    if (!existingRating) {
      const { zagrebDate } = getZagrebParts(now);
      const { count } = await admin
        .from("point_ledger")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("reason", "dish_rating")
        .gte("created_at", getZagrebMidnightIso(zagrebDate));

      if ((count ?? 0) < POINTS.MAX_RATED_DISHES_REWARDED_PER_DAY) {
        pointsAwarded = await awardPointsWithCap(
          admin,
          user.id,
          "dish_rating",
          POINTS.DISH_RATING,
          entry_id
        );
      }
    }

    return NextResponse.json({
      ok: true,
      today_rating_avg: todayAvg,
      today_rating_count: todayCount,
      pointsAwarded,
    });
  } catch (err) {
    console.error("POST /api/menu/rate failed:", err);
    return NextResponse.json(
      { error: "Nije moguće spremiti ocjenu." },
      { status: 500 }
    );
  }
}
