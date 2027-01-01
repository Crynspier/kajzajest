import { NextResponse } from "next/server";
import { computeLiveCrowdState } from "@/lib/algorithms";
import type { MealPeriod } from "@/lib/constants";
import {
  findMenuSimilarities,
  type MenuDayPeriodSnapshot,
} from "@/lib/menuSimilarity";
import {
  canConfirmMealPeriod,
  DEFAULT_SCHEDULE_RULES,
  getCurrentWeekDays,
  getZagrebParts,
  resolveScheduleStatus,
  type ScheduleRuleRow,
} from "@/lib/schedule";
import {
  createSupabaseAdminClient,
  createSupabasePublicClient,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const PUBLIC_CACHE_HEADERS = {
  "Cache-Control": "public, max-age=0, s-maxage=8, stale-while-revalidate=20",
  "Vercel-CDN-Cache-Control": "public, s-maxage=8, stale-while-revalidate=20",
};

export async function GET() {
  try {
    // Purely public, cookie-free client so Vercel Edge CDN caches this response across all users!
    const admin = createSupabaseAdminClient();
    const db = admin ?? createSupabasePublicClient();

    const now = new Date();
    const z = getZagrebParts(now);
    const weekSlots = getCurrentWeekDays(z.zagrebDate);
    const weekStart = weekSlots[0].date;
    const weekEnd = weekSlots[weekSlots.length - 1].date;
    const [wsY, wsM, wsD] = weekStart.split("-").map(Number);
    const historyStart = new Date(Date.UTC(wsY, (wsM || 1) - 1, (wsD || 1) - 90))
      .toISOString()
      .slice(0, 10);
    const cutoffIso = new Date(now.getTime() - 45 * 60_000).toISOString();

    const [
      scheduleRes,
      reportsRes,
      histRes,
      weekEntriesRes,
      changesRes,
      catalogRes,
      archiveMenusRes,
    ] = await Promise.all([
      db
        .from("schedule_rules")
        .select("day_type, override_date, open_time, close_time, windows, note, is_closed"),
      db
        .from("crowd_reports")
        .select("line_code, line_2_mode, queue_stage, effective_weight, created_at")
        .gte("created_at", cutoffIso)
        .order("created_at", { ascending: false })
        .limit(120),
      db
        .from("historical_crowd_profile")
        .select("line_code, slot_15m, avg_stage")
        .eq("day_of_week", z.dayOfWeek),
      db
        .from("daily_menu_entries")
        .select(
          `id, menu_date, meal_period, menu_group, source, availability_status,
           confidence_score, available_votes, low_votes, sold_out_votes,
           today_rating_avg, today_rating_count, last_confirmed_at, dish_id,
           dish:dish_catalog (id, slug, name, category, is_order_item, historical_avg_rating, historical_rating_count)`
        )
        .gte("menu_date", weekStart)
        .lte("menu_date", weekEnd)
        .order("confidence_score", { ascending: false }),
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
      db
        .from("daily_menu_entries")
        .select("menu_date, meal_period, menu_group, dish_id, dish:dish_catalog (name, category)")
        .eq("source", "official")
        .in("meal_period", ["breakfast", "lunch", "dinner"])
        .gte("menu_date", historyStart)
        .lte("menu_date", weekEnd)
        .limit(2500),
    ]);

    if (scheduleRes.error && scheduleRes.error.code === "42P01") {
      const sched = resolveScheduleStatus(DEFAULT_SCHEDULE_RULES, now);
      return NextResponse.json(
        {
          needsMigration: true,
          schedule: sched,
          selectedDate: sched.zagrebDate,
          weekDays: weekSlots.map((w) => ({
            ...w,
            hasOfficialMenu: false,
            changeCount: 0,
            override: null,
          })),
          lines: { line_1: null, line_2: null },
          hourlyCrowd: [],
          weekEntries: [],
          weekMenuChanges: [],
          weekMenuSimilarities: [],
          pultCatalog: [],
          orderCatalog: [],
          knownDishes: [],
          mealPermissions: {},
        },
        { headers: PUBLIC_CACHE_HEADERS }
      );
    }

    const scheduleRows =
      (scheduleRes.data as ScheduleRuleRow[] | null) ?? DEFAULT_SCHEDULE_RULES;
    const schedule = resolveScheduleStatus(scheduleRows, now);
    const overrideByDate = new Map<string, ScheduleRuleRow>();
    for (const row of scheduleRows) {
      if (row.day_type === "holiday_override" && row.override_date) {
        overrideByDate.set(row.override_date, row);
      }
    }

    const reports = reportsRes.data ?? [];
    const histRows = histRes.data ?? [];
    const histMap = new Map<string, number>();
    const hourlyBuckets = new Map<number, { sum: number; count: number }>();

    for (const h of histRows) {
      const stageVal = Number(h.avg_stage);
      if (h.slot_15m === z.slot15m) {
        histMap.set(h.line_code, stageVal);
      }
      if (h.line_code === "line_1") {
        const hr = Math.floor(Number(h.slot_15m) / 4);
        const bucket = hourlyBuckets.get(hr) ?? { sum: 0, count: 0 };
        bucket.sum += stageVal;
        bucket.count += 1;
        hourlyBuckets.set(hr, bucket);
      }
    }

    const openHour = Number(schedule.openTime.split(":")[0] || 8);
    const closeHour = Math.min(22, Number(schedule.closeTime.split(":")[0] || 22));
    const hourlyCrowd: Array<{ hour: number; avgStage: number }> = [];
    for (let hr = openHour; hr < closeHour; hr += 1) {
      const b = hourlyBuckets.get(hr);
      if (b && b.count > 0) {
        hourlyCrowd.push({
          hour: hr,
          avgStage: Number((b.sum / b.count).toFixed(2)),
        });
      }
    }

    const line1State = computeLiveCrowdState(
      reports.filter((r) => r.line_code === "line_1"),
      now,
      histMap.get("line_1") ?? 1,
      false
    );
    const rawLine2State = computeLiveCrowdState(
      reports.filter((r) => r.line_code === "line_2"),
      now,
      histMap.get("line_2") ?? 0,
      true
    );
    // When no live reports exist for Line 2 during an active order window, show "orders" instead of falsely "closed"
    const line2State =
      !rawLine2State.is_live && schedule.orders.active
        ? { ...rawLine2State, line_2_mode: "orders" as const }
        : rawLine2State;

    const weekEntries = weekEntriesRes.data ?? [];
    const weekMenuChanges = changesRes.error ? [] : (changesRes.data ?? []);

    const officialDates = new Set(
      weekEntries
        .filter((e) => e.source === "official")
        .map((e) => e.menu_date)
    );
    const changeCountByDate = new Map<string, number>();
    for (const c of weekMenuChanges) {
      changeCountByDate.set(
        c.menu_date,
        (changeCountByDate.get(c.menu_date) ?? 0) + 1
      );
    }

    const weekDays = weekSlots.map((slot) => {
      const ov = overrideByDate.get(slot.date);
      return {
        ...slot,
        hasOfficialMenu: officialDates.has(slot.date),
        changeCount: changeCountByDate.get(slot.date) ?? 0,
        override: ov
          ? {
              isClosed: Boolean(ov.is_closed),
              openTime: ov.open_time,
              closeTime: ov.close_time,
              note: ov.note ?? null,
            }
          : null,
      };
    });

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
      periods.map((p) => [p, canConfirmMealPeriod(schedule, schedule.zagrebDate, p)])
    );

    // Compute high-confidence historical menu repeats & consecutive-day copy-paste alerts
    const snapMap = new Map<string, MenuDayPeriodSnapshot>();
    for (const raw of archiveMenusRes.data ?? []) {
      const dishObj = Array.isArray(raw.dish) ? raw.dish[0] : raw.dish;
      if (!dishObj?.name) continue;
      const period = raw.meal_period as "breakfast" | "lunch" | "dinner";
      const key = `${raw.menu_date}|${period}`;
      let snap = snapMap.get(key);
      if (!snap) {
        snap = { menu_date: raw.menu_date, meal_period: period, dishes: [] };
        snapMap.set(key, snap);
      }
      snap.dishes.push({
        dish_id: raw.dish_id,
        name: dishObj.name,
        category: dishObj.category,
        menu_group: raw.menu_group ?? null,
      });
    }
    const weekMenuSimilarities = findMenuSimilarities(
      Array.from(snapMap.values()),
      new Set(weekSlots.map((w) => w.date))
    );

    return NextResponse.json(
      {
        needsMigration: false,
        serviceConfigured: Boolean(admin),
        schedule,
        selectedDate: schedule.zagrebDate,
        weekDays,
        lines: {
          line_1: { line_code: "line_1", ...line1State },
          line_2: { line_code: "line_2", ...line2State },
        },
        hourlyCrowd,
        weekEntries,
        weekMenuChanges,
        weekMenuSimilarities,
        pultCatalog,
        orderCatalog,
        knownDishes,
        mealPermissions,
      },
      { headers: PUBLIC_CACHE_HEADERS }
    );
  } catch (err) {
    console.error("GET /api/live failed:", err);
    return NextResponse.json(
      { error: "Nije moguće učitati trenutno stanje menze." },
      { status: 500 }
    );
  }
}
