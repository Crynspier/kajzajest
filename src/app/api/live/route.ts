import { NextResponse } from "next/server";
import { computeLiveCrowdState } from "@/lib/algorithms";
import type { MealPeriod } from "@/lib/constants";
import {
  canConfirmMealPeriod,
  DEFAULT_SCHEDULE_RULES,
  getCurrentWeekDays,
  resolveScheduleStatus,
  type ScheduleRuleRow,
} from "@/lib/schedule";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    const admin = createSupabaseAdminClient();
    const db = admin ?? supabase;

    const now = new Date();
    const url = new URL(request.url);
    const requestedDate = url.searchParams.get("date");

    const { data: scheduleRows, error: schedErr } = await db
      .from("schedule_rules")
      .select("day_type, override_date, open_time, close_time, windows, note, is_closed");

    if (schedErr && schedErr.code === "42P01") {
      const sched = resolveScheduleStatus(DEFAULT_SCHEDULE_RULES, now);
      return NextResponse.json({
        needsMigration: true,
        schedule: sched,
        selectedDate: sched.zagrebDate,
        weekDays: getCurrentWeekDays(sched.zagrebDate).map((w) => ({
          ...w,
          hasOfficialMenu: false,
          changeCount: 0,
        })),
        lines: { line_1: null, line_2: null },
        entries: [],
        menuChanges: [],
        pultCatalog: [],
        orderCatalog: [],
        checkIn: { active: false },
        mealPermissions: {},
      });
    }

    const schedule = resolveScheduleStatus(
      (scheduleRows as ScheduleRuleRow[] | null) ?? DEFAULT_SCHEDULE_RULES,
      now
    );

    const weekSlots = getCurrentWeekDays(schedule.zagrebDate);
    const weekDateSet = new Set(weekSlots.map((w) => w.date));
    const selectedDate =
      requestedDate && weekDateSet.has(requestedDate)
        ? requestedDate
        : schedule.zagrebDate;
    const weekStart = weekSlots[0].date;
    const weekEnd = weekSlots[weekSlots.length - 1].date;

    const cutoffIso = new Date(now.getTime() - 45 * 60_000).toISOString();

    const [
      reportsRes,
      histRes,
      entriesRes,
      weekEntriesMetaRes,
      changesRes,
      catalogRes,
      authRes,
    ] = await Promise.all([
      db
        .from("crowd_reports")
        .select("line_code, line_2_mode, queue_stage, effective_weight, created_at")
        .gte("created_at", cutoffIso)
        .order("created_at", { ascending: false })
        .limit(120),
      db
        .from("historical_crowd_profile")
        .select("line_code, avg_stage")
        .eq("day_of_week", schedule.dayOfWeek)
        .eq("slot_15m", schedule.slot15m),
      db
        .from("daily_menu_entries")
        .select(
          `id, menu_date, meal_period, menu_group, source, availability_status,
           confidence_score, available_votes, low_votes, sold_out_votes,
           today_rating_avg, today_rating_count, last_confirmed_at, dish_id,
           dish:dish_catalog (id, slug, name, category, is_order_item, historical_avg_rating, historical_rating_count)`
        )
        .eq("menu_date", selectedDate)
        .order("confidence_score", { ascending: false }),
      db
        .from("daily_menu_entries")
        .select("menu_date, source")
        .gte("menu_date", weekStart)
        .lte("menu_date", weekEnd),
      db
        .from("menu_change_log")
        .select("id, menu_date, meal_period, change_type, dish_name, detected_at")
        .gte("menu_date", weekStart)
        .lte("menu_date", weekEnd)
        .order("detected_at", { ascending: false }),
      db
        .from("dish_catalog")
        .select(
          "id, slug, name, category, is_order_item, is_curated, historical_avg_rating, historical_rating_count"
        )
        .eq("is_curated", true)
        .order("name", { ascending: true }),
      supabase.auth.getUser(),
    ]);

    const reports = reportsRes.data ?? [];
    const histMap = new Map<string, number>();
    for (const h of histRes.data ?? []) {
      histMap.set(h.line_code, Number(h.avg_stage));
    }

    const line1State = computeLiveCrowdState(
      reports.filter((r) => r.line_code === "line_1"),
      now,
      histMap.get("line_1") ?? 1,
      false
    );
    const line2State = computeLiveCrowdState(
      reports.filter((r) => r.line_code === "line_2"),
      now,
      histMap.get("line_2") ?? 0,
      true
    );

    // Gracefully handle menu_change_log before migration 004 is applied
    const allWeekChanges = changesRes.error ? [] : (changesRes.data ?? []);
    const officialDates = new Set(
      (weekEntriesMetaRes.data ?? [])
        .filter((e) => e.source === "official")
        .map((e) => e.menu_date)
    );
    const changeCountByDate = new Map<string, number>();
    for (const c of allWeekChanges) {
      changeCountByDate.set(c.menu_date, (changeCountByDate.get(c.menu_date) ?? 0) + 1);
    }

    const weekDays = weekSlots.map((slot) => ({
      ...slot,
      hasOfficialMenu: officialDates.has(slot.date),
      changeCount: changeCountByDate.get(slot.date) ?? 0,
    }));

    const selectedDateChanges = allWeekChanges.filter(
      (c) => c.menu_date === selectedDate
    );

    // Check active user check-in + own ratings + own votes on selected date's entries
    let checkIn: { active: boolean; zone?: string; expires_at?: string } = {
      active: false,
    };
    const userRatings: Record<string, number> = {};
    const userVotes: Record<string, "available" | "low" | "sold_out"> = {};

    const entryIds = (entriesRes.data ?? []).map((e) => e.id);
    const user = authRes.data?.user;
    const isRegistered = Boolean(
      user &&
        !user.is_anonymous &&
        ((user.identities ?? []).length > 0 || Boolean(user.email))
    );
    if (user) {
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
          .eq("user_id", user.id),
        entryIds.length > 0
          ? db
              .from("dish_status_votes")
              .select("entry_id, vote, created_at")
              .eq("user_id", user.id)
              .in("entry_id", entryIds)
              .order("created_at", { ascending: true })
          : Promise.resolve({ data: [] as Array<{ entry_id: string; vote: string }> }),
      ]);

      if (ciRes.data) {
        checkIn = {
          active: true,
          zone: ciRes.data.gps_zone,
          expires_at: ciRes.data.expires_at,
        };
      }
      for (const r of ratingsRes.data ?? []) {
        userRatings[r.entry_id] = r.stars;
      }
      for (const v of votesRes.data ?? []) {
        userVotes[v.entry_id] = v.vote as "available" | "low" | "sold_out";
      }
    }

    const allCatalog = catalogRes.data ?? [];
    const pultCatalog = allCatalog.filter((c) =>
      ["dessert", "fruit", "bakery"].includes(c.category)
    );
    const orderCatalog = allCatalog.filter((c) =>
      ["order_morning", "order_hot"].includes(c.category)
    );
    const knownDishes = allCatalog.filter((c) =>
      ["soup", "main", "side", "salad", "extra"].includes(c.category)
    );

    const periods: MealPeriod[] = ["breakfast", "lunch", "dinner", "orders", "all_day"];
    const mealPermissions = Object.fromEntries(
      periods.map((p) => [p, canConfirmMealPeriod(schedule, selectedDate, p)])
    );

    return NextResponse.json({
      needsMigration: false,
      serviceConfigured: Boolean(admin),
      schedule,
      selectedDate,
      weekDays,
      lines: {
        line_1: { line_code: "line_1", ...line1State },
        line_2: { line_code: "line_2", ...line2State },
      },
      entries: entriesRes.data ?? [],
      menuChanges: selectedDateChanges,
      pultCatalog,
      orderCatalog,
      knownDishes,
      checkIn,
      isRegistered,
      userRatings,
      userVotes,
      mealPermissions,
    });
  } catch (err) {
    console.error("GET /api/live failed:", err);
    return NextResponse.json(
      { error: "Nije moguće učitati trenutno stanje menze." },
      { status: 500 }
    );
  }
}
