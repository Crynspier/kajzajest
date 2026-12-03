import { NextResponse } from "next/server";
import { z } from "zod";
import {
  classifyGpsZone,
  computeDishAvailability,
  CROWDSOURCED_CONFIRM_MIN_USERS,
  slugifyDishName,
} from "@/lib/algorithms";
import {
  COOLDOWN_MINUTES,
  MENZA_COORDS,
  type MealPeriod,
  POINTS,
} from "@/lib/constants";
import { isValidDishName, sanitizeUserText } from "@/lib/sanitize";
import {
  canConfirmMealPeriod,
  DEFAULT_SCHEDULE_RULES,
  getZagrebParts,
  resolveScheduleStatus,
  type ScheduleRuleRow,
} from "@/lib/schedule";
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
import { verifyTurnstileToken } from "@/lib/turnstile";

const DishVoteSchema = z.object({
  entry_id: z.string().uuid().optional(),
  dish_id: z.string().uuid().optional(),
  custom_dish_name: z
    .string()
    .transform((v) => sanitizeUserText(v, 64))
    .refine(
      (v) => isValidDishName(v),
      "Naziv jela mora sadržavati barem 2 slova ili broja."
    )
    .optional(),
  custom_category: z
    .enum(["dessert", "fruit", "bakery", "main", "side", "extra"])
    .optional(),
  meal_period: z
    .enum(["breakfast", "lunch", "dinner", "orders", "all_day"])
    .default("all_day"),
  vote: z.enum(["available", "low", "sold_out"]),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  accuracy: z.number().min(0).max(10000).optional(),
  devSimulate: z.boolean().optional(),
  turnstileToken: z.string().nullable().optional(),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const ipRl = checkRateLimit(`vote-ip:${ip}`, 80, 15 * 60_000);
    if (!ipRl.allowed) {
      return NextResponse.json(
        { error: "Previše zahtjeva s ove mreže. Pokušaj za par minuta." },
        { status: 429, headers: { "Retry-After": String(ipRl.retryAfterSec) } }
      );
    }

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Sesija nije pronađena. Osvježi stranicu." },
        { status: 401 }
      );
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json(
        { error: "Server nije spojen na Supabase (nedostaje SUPABASE_SERVICE_ROLE_KEY)." },
        { status: 503 }
      );
    }

    const parsed = DishVoteSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Neispravni podaci glasa." },
        { status: 400 }
      );
    }

    const {
      entry_id,
      dish_id,
      custom_dish_name,
      custom_category,
      meal_period,
      vote,
      devSimulate,
      turnstileToken,
    } = parsed.data;

    if (!entry_id && !dish_id && !custom_dish_name) {
      return NextResponse.json(
        { error: "Odaberi jelo za prijavu." },
        { status: 400 }
      );
    }

    const turnstile = await verifyTurnstileToken(turnstileToken, ip);
    if (!turnstile.ok) {
      return NextResponse.json({ error: turnstile.error }, { status: 403 });
    }

    const allowDevBypass =
      process.env.NODE_ENV !== "production" &&
      process.env.NEXT_PUBLIC_DEV_BYPASS_GPS === "true" &&
      devSimulate === true;

    const lat = allowDevBypass ? MENZA_COORDS.lat : parsed.data.lat;
    const lng = allowDevBypass ? MENZA_COORDS.lng : parsed.data.lng;
    const accuracy = allowDevBypass ? 15 : (parsed.data.accuracy ?? 999);

    if (lat === undefined || lng === undefined) {
      return NextResponse.json(
        { error: "Za prijavu dostupnosti jela potrebna je GPS lokacija." },
        { status: 400 }
      );
    }

    const gps = classifyGpsZone(lat, lng, accuracy);
    if (!gps.allowed) {
      const msg =
        gps.reason === "accuracy_too_low"
          ? `GPS signal je preslab (±${gps.accuracyMeters} m).`
          : `Udaljen si ~${gps.distanceMeters} m od menze. Prijava jela je moguća samo u krugu menze i doma.`;
      return NextResponse.json({ error: msg, gps }, { status: 403 });
    }

    const profile = await ensureUserProfile(admin, user);
    const now = new Date();
    const { zagrebDate } = getZagrebParts(now);

    const { data: scheduleRows } = await admin
      .from("schedule_rules")
      .select("day_type, override_date, open_time, close_time, windows, note, is_closed");
    const schedule = resolveScheduleStatus(
      (scheduleRows as ScheduleRuleRow[] | null) ?? DEFAULT_SCHEDULE_RULES,
      now
    );

    // Resolve or create daily_menu_entries row
    let targetEntryId = entry_id ?? null;
    let entrySource: "official" | "crowdsourced" | "permanent_order" = "crowdsourced";

    const isRegistered = Boolean(
      !user.is_anonymous &&
        ((user.identities ?? []).length > 0 || Boolean(user.email))
    );

    if (!targetEntryId) {
      // Only registered users (Google, Discord or Email Magic Link) can add new items to today's menu.
      // Unregistered anonymous guests can only confirm or reject already-listed items.
      if (!isRegistered) {
        return NextResponse.json(
          {
            error:
              "Dodavanje novih jela dostupno je samo registriranim korisnicima (poveži Google, Discord ili Email na tabu Profil). Kao gost možeš potvrditi ili odbiti već prikazana jela.",
          },
          { status: 403 }
        );
      }
      // Check active meal window BEFORE creating a new entry
      let targetPeriodForCheck: MealPeriod = meal_period;
      if (dish_id) {
        const { data: catCheck } = await admin
          .from("dish_catalog")
          .select("is_order_item")
          .eq("id", dish_id)
          .maybeSingle();
        if (catCheck?.is_order_item) targetPeriodForCheck = "orders";
      }

      const perm = canConfirmMealPeriod(schedule, zagrebDate, targetPeriodForCheck);
      if (!perm.allowed) {
        return NextResponse.json(
          { error: perm.reason ?? "Potvrđivanje nije dopušteno izvan aktivnog termina." },
          { status: 403 }
        );
      }

      let resolvedDishId = dish_id ?? null;
      if (!resolvedDishId && custom_dish_name) {
        const cleanSlug = slugifyDishName(custom_dish_name);
        const customSlug = `custom-${cleanSlug}`;

        // First check if an official/curated or previously added dish already matches this normalized slug
        const { data: existingCat } = await admin
          .from("dish_catalog")
          .select("id")
          .in("slug", [cleanSlug, customSlug])
          .limit(1)
          .maybeSingle();

        if (existingCat) {
          resolvedDishId = existingCat.id;
        } else {
          const { data: cat } = await admin
            .from("dish_catalog")
            .upsert(
              {
                slug: customSlug,
                name: custom_dish_name,
                category: custom_category ?? "extra",
                is_order_item: false,
                is_curated: false,
              },
              { onConflict: "slug" }
            )
            .select("id")
            .single();
          resolvedDishId = cat?.id ?? null;
        }
      }

      if (!resolvedDishId) {
        return NextResponse.json(
          { error: "Nije moguće pronaći jelo u katalogu." },
          { status: 400 }
        );
      }

      const { data: catRow } = await admin
        .from("dish_catalog")
        .select("id, category, is_order_item")
        .eq("id", resolvedDishId)
        .single();

      const resolvedSource = catRow?.is_order_item ? "permanent_order" : "crowdsourced";
      const resolvedPeriod = catRow?.is_order_item ? "orders" : meal_period;
      const menuGroup =
        catRow?.category === "dessert"
          ? "Kolači"
          : catRow?.category === "fruit"
            ? "Voće"
            : catRow?.category === "bakery"
              ? "Peciva & Ekstra"
              : catRow?.is_order_item
                ? "Jela po narudžbi"
                : resolvedPeriod === "all_day"
                  ? "Dodatno na pultu"
                  : "Dodatno na liniji";

      const { data: entryRow } = await admin
        .from("daily_menu_entries")
        .upsert(
          {
            menu_date: zagrebDate,
            meal_period: resolvedPeriod,
            dish_id: resolvedDishId,
            menu_group: menuGroup,
            source: resolvedSource,
            availability_status: vote === "available" ? "available" : "unconfirmed",
            confidence_score: resolvedSource === "permanent_order" ? 75 : 35,
          },
          { onConflict: "menu_date,meal_period,dish_id" }
        )
        .select("id, source")
        .single();

      targetEntryId = entryRow?.id ?? null;
      entrySource =
        (entryRow?.source as "official" | "crowdsourced" | "permanent_order") ??
        resolvedSource;
    } else {
      const { data: existingEntry } = await admin
        .from("daily_menu_entries")
        .select("id, source, menu_date, meal_period")
        .eq("id", targetEntryId)
        .single();
      if (!existingEntry) {
        return NextResponse.json({ error: "Stavka menija nije pronađena." }, { status: 404 });
      }
      const perm = canConfirmMealPeriod(
        schedule,
        existingEntry.menu_date,
        existingEntry.meal_period as MealPeriod
      );
      if (!perm.allowed) {
        return NextResponse.json(
          { error: perm.reason ?? "Potvrđivanje nije dopušteno izvan aktivnog termina." },
          { status: 403 }
        );
      }
      entrySource = existingEntry.source as
        | "official"
        | "crowdsourced"
        | "permanent_order";
    }

    if (!targetEntryId) {
      return NextResponse.json({ error: "Greška pri kreiranju stavke." }, { status: 500 });
    }

    // Per-dish cooldowns (users can vote on as many different dishes as they want):
    // 1. 20-min cooldown on repeating the identical vote for the same dish
    // 2. Short 45-second lock after voting before switching vote on the same dish
    const cooldownSince = new Date(
      now.getTime() - COOLDOWN_MINUTES.DISH_VOTE * 60_000
    ).toISOString();

    const { data: recentOwnVote } = await admin
      .from("dish_status_votes")
      .select("id, vote, created_at")
      .eq("user_id", user.id)
      .eq("entry_id", targetEntryId)
      .gte("created_at", cooldownSince)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (recentOwnVote) {
      const ageSec = Math.floor(
        (now.getTime() - new Date(recentOwnVote.created_at).getTime()) / 1000
      );
      if (recentOwnVote.vote === vote) {
        return NextResponse.json(
          { error: "Već si označio ovaj status za to jelo." },
          { status: 429 }
        );
      }
      if (ageSec < 45) {
        const waitSec = Math.max(1, 45 - ageSec);
        return NextResponse.json(
          { error: `Pričekaj još ${waitSec} s prije promjene glasa za ovo jelo.` },
          { status: 429 }
        );
      }
    }

    const trustScore = Number(profile?.trust_score ?? 1.0);
    const effectiveWeight = Number((trustScore * gps.weightMultiplier).toFixed(3));

    const { data: insertedVote } = await admin
      .from("dish_status_votes")
      .insert({
        entry_id: targetEntryId,
        user_id: user.id,
        vote,
        gps_zone: gps.zone,
        effective_weight: effectiveWeight,
      })
      .select("id")
      .single();

    // Refresh check-in window (deduped within 10 min)
    await recordCheckInDeduped(admin, user.id, gps, now);

    // Recompute entry status & confidence from all today's votes on this entry
    const { data: allVotes } = await admin
      .from("dish_status_votes")
      .select("user_id, vote, effective_weight, created_at")
      .eq("entry_id", targetEntryId)
      .order("created_at", { ascending: true });

    const computed = computeDishAvailability(entrySource, allVotes ?? [], now);

    const { data: updatedEntry } = await admin
      .from("daily_menu_entries")
      .update({
        availability_status: computed.availability_status,
        confidence_score: computed.confidence_score,
        available_votes: computed.available_votes,
        low_votes: computed.low_votes,
        sold_out_votes: computed.sold_out_votes,
        last_confirmed_at: computed.last_confirmed_at,
      })
      .eq("id", targetEntryId)
      .select(
        `id, menu_date, meal_period, menu_group, source, availability_status,
         confidence_score, available_votes, low_votes, sold_out_votes,
         today_rating_avg, today_rating_count, last_confirmed_at, dish_id,
         dish:dish_catalog (id, slug, name, category, is_order_item, historical_avg_rating, historical_rating_count)`
      )
      .single();

    // Award points when vote confirms another user's vote, AND award +15 first-spotter bonus
    // when a crowdsourced dish crosses the 3-person confirmation quorum!
    const distinctUsers = new Set((allVotes ?? []).map((v) => v.user_id));
    let pointsAwarded = 0;
    if (distinctUsers.size >= 2) {
      pointsAwarded = await awardPointsWithCap(
        admin,
        user.id,
        "dish_confirmed",
        POINTS.DISH_VOTE_CONFIRMED,
        insertedVote?.id
      );
    }

    if (
      entrySource === "crowdsourced" &&
      computed.availability_status === "available" &&
      computed.available_votes >= CROWDSOURCED_CONFIRM_MIN_USERS
    ) {
      const firstAvailVote = (allVotes ?? []).find((v) => v.vote === "available");
      if (firstAvailVote) {
        const { count: alreadyRewarded } = await admin
          .from("point_ledger")
          .select("id", { count: "exact", head: true })
          .eq("reason", "first_dish_confirmed")
          .eq("ref_id", targetEntryId);

        if ((alreadyRewarded ?? 0) === 0) {
          const bonus = await awardPointsWithCap(
            admin,
            firstAvailVote.user_id,
            "first_dish_confirmed",
            POINTS.FIRST_IN_SLOT_BONUS,
            targetEntryId
          );
          if (firstAvailVote.user_id === user.id) {
            pointsAwarded += bonus;
          }
        }
      }
    }

    const msg =
      vote === "sold_out" && computed.availability_status !== "sold_out"
        ? `Zabilježeno (${computed.sold_out_votes}/5)! Jelo se prekriži tek kad to potvrdi najmanje 5 osoba.`
        : entrySource === "crowdsourced" && computed.availability_status === "unconfirmed"
          ? `Prijavljeno (${computed.available_votes}/${CROWDSOURCED_CONFIRM_MIN_USERS})! Kad potvrde ukupno ${CROWDSOURCED_CONFIRM_MIN_USERS} studenta, postaje potvrđeno i prvi prijavitelj dobiva +15 bodova.`
          : pointsAwarded > 0
            ? `Status potvrđen (+${pointsAwarded} bodova)!`
            : "Status jela ažuriran!";

    return NextResponse.json({
      ok: true,
      pointsAwarded,
      entry: updatedEntry,
      message: msg,
    });
  } catch (err) {
    console.error("POST /api/menu/vote failed:", err);
    return NextResponse.json(
      { error: "Greška pri ažuriranju statusa jela." },
      { status: 500 }
    );
  }
}

const WithdrawVoteSchema = z.object({
  entry_id: z.string().uuid(),
});

export async function DELETE(request: Request) {
  try {
    const ip = getClientIp(request);
    const ipRl = checkRateLimit(`vote-del-ip:${ip}`, 30, 15 * 60_000);
    if (!ipRl.allowed) {
      return NextResponse.json(
        { error: "Previše zahtjeva u kratkom vremenu. Pokušaj kasnije." },
        { status: 429, headers: { "Retry-After": String(ipRl.retryAfterSec) } }
      );
    }

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Sesija nije pronađena." }, { status: 401 });
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "Server nije spojen na Supabase." }, { status: 503 });
    }

    const parsed = WithdrawVoteSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Neispravan ID stavke." }, { status: 400 });
    }

    const { entry_id } = parsed.data;

    // Short 45-second lock right after voting so a vote cannot be spammed/removed immediately
    const { data: latestVote } = await admin
      .from("dish_status_votes")
      .select("id, created_at")
      .eq("entry_id", entry_id)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestVote) {
      const ageSec = Math.floor(
        (Date.now() - new Date(latestVote.created_at).getTime()) / 1000
      );
      if (ageSec < 45) {
        const waitSec = Math.max(1, 45 - ageSec);
        return NextResponse.json(
          { error: `Prijavu možeš povući tek za ${waitSec} s.` },
          { status: 429 }
        );
      }
    }

    const { data: entry } = await admin
      .from("daily_menu_entries")
      .select("id, source")
      .eq("id", entry_id)
      .maybeSingle();

    if (!entry) {
      return NextResponse.json({ error: "Stavka nije pronađena." }, { status: 404 });
    }

    // Delete this user's status votes on this entry
    await admin
      .from("dish_status_votes")
      .delete()
      .eq("entry_id", entry_id)
      .eq("user_id", user.id);

    const { data: remainingVotes } = await admin
      .from("dish_status_votes")
      .select("user_id, vote, effective_weight, created_at")
      .eq("entry_id", entry_id)
      .order("created_at", { ascending: true });

    // If it was a crowdsourced / order-report entry with 0 remaining votes, remove the entry cleanly
    if (
      (entry.source === "crowdsourced" || entry.source === "permanent_order") &&
      (remainingVotes ?? []).length === 0
    ) {
      await admin.from("daily_menu_entries").delete().eq("id", entry_id);
      return NextResponse.json({
        ok: true,
        removedEntry: true,
        message: "Tvoja prijava jela je povučena i uklonjena.",
      });
    }

    const computed = computeDishAvailability(
      entry.source as "official" | "crowdsourced" | "permanent_order",
      remainingVotes ?? [],
      new Date()
    );

    await admin
      .from("daily_menu_entries")
      .update({
        availability_status: computed.availability_status,
        confidence_score: computed.confidence_score,
        available_votes: computed.available_votes,
        low_votes: computed.low_votes,
        sold_out_votes: computed.sold_out_votes,
        last_confirmed_at: computed.last_confirmed_at,
      })
      .eq("id", entry_id);

    return NextResponse.json({
      ok: true,
      removedEntry: false,
      message: "Tvoja prijava je povučena.",
    });
  } catch (err) {
    console.error("DELETE /api/menu/vote failed:", err);
    return NextResponse.json(
      { error: "Nije moguće povući prijavu." },
      { status: 500 }
    );
  }
}
