import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classifyGpsZone,
  computeDishAvailability,
  computeLiveCrowdState,
  evaluateTrustUpdate,
  haversineMeters,
  slugifyDishName,
} from "../algorithms";
import { MENZA_COORDS } from "../constants";
import {
  canConfirmMealPeriod,
  DEFAULT_SCHEDULE_RULES,
  getCurrentWeekDays,
  getZagrebInstantMs,
  getZagrebMidnightIso,
  resolveScheduleStatus,
} from "../schedule";
import {
  compareMenuSnapshots,
  findMenuSimilarities,
  type MenuDayPeriodSnapshot,
} from "../menuSimilarity";
import {
  isValidDishName,
  sanitizeSafeRedirectPath,
  sanitizeUserText,
} from "../sanitize";
import { _resetRateLimitsForTest, checkRateLimit } from "../server/rateLimit";

describe("GPS 2-zone rules (Menza vs Dom vs Outside)", () => {
  it("grants full weight inside menza radius (<= 50m)", () => {
    const res = classifyGpsZone(MENZA_COORDS.lat, MENZA_COORDS.lng, 18);
    assert.equal(res.allowed, true);
    if (res.allowed) {
      assert.equal(res.zone, "menza");
      assert.equal(res.weightMultiplier, 1.0);
    }
  });

  it("grants soft weight (0.5x) inside studentski dom ring (50m..200m)", () => {
    // ~110m north of menza (dorm room)
    const res = classifyGpsZone(MENZA_COORDS.lat + 0.001, MENZA_COORDS.lng, 25);
    assert.equal(res.allowed, true);
    if (res.allowed) {
      assert.equal(res.zone, "dom");
      assert.equal(res.weightMultiplier, 0.5);
    }
  });

  it("strictly blocks users outside campus (> 200m)", () => {
    // ~245m north of menza (beyond 200m perimeter)
    const res = classifyGpsZone(MENZA_COORDS.lat + 0.0022, MENZA_COORDS.lng, 20);
    assert.equal(res.allowed, false);
    if (!res.allowed) {
      assert.equal(res.reason, "outside_campus");
    }
  });

  it("blocks overly inaccurate GPS readings (> 150m accuracy)", () => {
    const res = classifyGpsZone(MENZA_COORDS.lat, MENZA_COORDS.lng, 220);
    assert.equal(res.allowed, false);
    if (!res.allowed) {
      assert.equal(res.reason, "accuracy_too_low");
    }
  });

  it("computes accurate Haversine distance", () => {
    const d = haversineMeters(46.3091, 16.34792, 46.3091, 16.34792);
    assert.equal(d, 0);
  });
});

describe("Crowd estimation & anti-troll weighted median", () => {
  const now = new Date("2026-12-02T12:30:00Z");

  it("resists a single troll outlier using weighted median", () => {
    const reports = [
      { queue_stage: 2, effective_weight: 1.2, created_at: "2026-12-02T12:25:00Z" },
      { queue_stage: 2, effective_weight: 1.0, created_at: "2026-12-02T12:27:00Z" },
      { queue_stage: 0, effective_weight: 0.4, created_at: "2026-12-02T12:29:00Z" }, // troll
    ];
    const state = computeLiveCrowdState(reports, now, 1, false);
    assert.equal(state.is_live, true);
    assert.equal(state.current_stage, 2);
    assert.equal(state.confidence_label, "high");
  });

  it("falls back to historical estimate when reports are older than 45 min", () => {
    const stale = [
      { queue_stage: 3, effective_weight: 1.5, created_at: "2026-12-02T11:30:00Z" },
    ];
    const state = computeLiveCrowdState(stale, now, 1.8, false);
    assert.equal(state.is_live, false);
    assert.equal(state.confidence_label, "estimate");
    assert.equal(state.current_stage, 2);
  });
});

describe("Dish availability quorum & confidence", () => {
  const now = new Date("2026-12-02T13:00:00Z");

  it("prevents fewer than 5 users from marking an official dish sold out", () => {
    const res = computeDishAvailability(
      "official",
      [
        { user_id: "u1", vote: "sold_out", effective_weight: 1.5, created_at: "2026-12-02T12:55:00Z" },
        { user_id: "u2", vote: "sold_out", effective_weight: 1.5, created_at: "2026-12-02T12:56:00Z" },
        { user_id: "u3", vote: "sold_out", effective_weight: 1.5, created_at: "2026-12-02T12:57:00Z" },
      ],
      now
    );
    assert.notEqual(res.availability_status, "sold_out");
    assert.equal(res.availability_status, "low");
  });

  it("marks dish sold_out once >= 5 distinct users cross weight quorum", () => {
    const res = computeDishAvailability(
      "official",
      [
        { user_id: "u1", vote: "sold_out", effective_weight: 1.0, created_at: "2026-12-02T12:54:00Z" },
        { user_id: "u2", vote: "sold_out", effective_weight: 1.0, created_at: "2026-12-02T12:55:00Z" },
        { user_id: "u3", vote: "sold_out", effective_weight: 1.0, created_at: "2026-12-02T12:56:00Z" },
        { user_id: "u4", vote: "sold_out", effective_weight: 1.0, created_at: "2026-12-02T12:57:00Z" },
        { user_id: "u5", vote: "sold_out", effective_weight: 1.0, created_at: "2026-12-02T12:58:00Z" },
      ],
      now
    );
    assert.equal(res.availability_status, "sold_out");
    assert.ok(res.confidence_score >= 75);
  });

  it("keeps crowdsourced dishes unconfirmed until >= 3 distinct users confirm", () => {
    const one = computeDishAvailability(
      "crowdsourced",
      [{ user_id: "u1", vote: "available", effective_weight: 1.0, created_at: "2026-12-02T12:55:00Z" }],
      now
    );
    assert.equal(one.availability_status, "unconfirmed");

    const three = computeDishAvailability(
      "crowdsourced",
      [
        { user_id: "u1", vote: "available", effective_weight: 1.0, created_at: "2026-12-02T12:55:00Z" },
        { user_id: "u2", vote: "available", effective_weight: 1.0, created_at: "2026-12-02T12:56:00Z" },
        { user_id: "u3", vote: "available", effective_weight: 1.0, created_at: "2026-12-02T12:57:00Z" },
      ],
      now
    );
    assert.equal(three.availability_status, "available");
    assert.ok(three.confidence_score >= 75);
  });
});

describe("Silent trust updates & Croatian slugification", () => {
  it("rewards matching reports and silently lowers troll weight", () => {
    const good = evaluateTrustUpdate(2, 2, 1.0);
    assert.equal(good.matched, true);
    assert.equal(good.nextTrust, 1.04);

    const troll = evaluateTrustUpdate(0, 3, 1.0);
    assert.equal(troll.matched, false);
    assert.equal(troll.nextTrust, 0.85);
  });

  it("normalizes Croatian diacritics cleanly", () => {
    assert.equal(slugifyDishName("Bečki odrezak + Đuveč i Čokoladni kolač"), "becki-odrezak-duvec-i-cokoladni-kolac");
  });
});

describe("Zagreb schedule resolution & active-window confirmation lock", () => {
  it("keeps Lunch active 11:00-18:00 with Orders overlay active 15:00-17:30", () => {
    // 2026-12-02 is Wednesday; 15:30 Zagreb = 14:30 UTC (CET = UTC+1)
    const status = resolveScheduleStatus(
      DEFAULT_SCHEDULE_RULES,
      new Date("2026-12-02T14:30:00Z")
    );
    assert.equal(status.isOpen, true);
    assert.equal(status.activeWindow?.meal_period, "lunch");
    assert.equal(status.orders.active, true);
    assert.equal(status.orders.current?.end, "17:30");
    assert.equal(status.defaultMealTab, "lunch");

    // At 15:30: BOTH lunch and orders (and pult) are allowed; breakfast is past; dinner is future
    assert.equal(canConfirmMealPeriod(status, "2026-12-02", "lunch").allowed, true);
    assert.equal(canConfirmMealPeriod(status, "2026-12-02", "orders").allowed, true);
    assert.equal(canConfirmMealPeriod(status, "2026-12-02", "all_day").allowed, true);
    assert.equal(canConfirmMealPeriod(status, "2026-12-02", "breakfast").state, "past_window");
    assert.equal(canConfirmMealPeriod(status, "2026-12-02", "dinner").state, "future_window");
    assert.equal(canConfirmMealPeriod(status, "2026-12-04", "lunch").state, "future_day");

    // At 10:35 Zagreb (09:35 UTC): breakfast + morning orders are BOTH active until 10:45
    const morning = resolveScheduleStatus(
      DEFAULT_SCHEDULE_RULES,
      new Date("2026-12-02T09:35:00Z")
    );
    assert.equal(morning.activeWindow?.meal_period, "breakfast");
    assert.equal(morning.orders.active, true);
    assert.equal(morning.orders.current?.end, "10:45");
    assert.equal(canConfirmMealPeriod(morning, "2026-12-02", "orders").allowed, true);

    // At 10:46 Zagreb (09:46 UTC): morning orders just closed; next at 15:00
    const afterMorningOrders = resolveScheduleStatus(
      DEFAULT_SCHEDULE_RULES,
      new Date("2026-12-02T09:46:00Z")
    );
    assert.equal(afterMorningOrders.orders.active, false);
    assert.equal(afterMorningOrders.orders.next?.start, "15:00");

    // At 12:30 Zagreb (11:30 UTC): lunch is active, orders NOT active yet (next at 15:00)
    const noon = resolveScheduleStatus(
      DEFAULT_SCHEDULE_RULES,
      new Date("2026-12-02T11:30:00Z")
    );
    assert.equal(noon.activeWindow?.meal_period, "lunch");
    assert.equal(noon.orders.active, false);
    assert.equal(noon.orders.next?.start, "15:00");
    assert.equal(canConfirmMealPeriod(noon, "2026-12-02", "lunch").allowed, true);
    assert.equal(canConfirmMealPeriod(noon, "2026-12-02", "orders").state, "future_window");
  });

  it("returns Mon-Sun 7-day week containing Zagreb date", () => {
    const days = getCurrentWeekDays("2026-12-02"); // Wednesday
    assert.equal(days.length, 7);
    assert.equal(days[0].date, "2026-11-30"); // Monday
    assert.equal(days[0].shortLabel, "Pon");
    assert.equal(days[2].isToday, true);
    assert.equal(days[6].date, "2026-12-06"); // Sunday
  });

  it("computes DST-accurate Zagreb midnight and order cutoff timestamps", () => {
    // Winter (CET = UTC+1): 2026-12-03 00:00 Zagreb == 2026-12-02T23:00:00.000Z
    assert.equal(getZagrebMidnightIso("2026-12-03"), "2026-12-02T23:00:00.000Z");
    assert.equal(
      new Date(getZagrebInstantMs("2026-12-03", "17:30")).toISOString(),
      "2026-12-03T16:30:00.000Z"
    );

    // Summer (CEST = UTC+2): 2026-07-15 00:00 Zagreb == 2026-07-14T22:00:00.000Z
    assert.equal(getZagrebMidnightIso("2026-07-15"), "2026-07-14T22:00:00.000Z");
    assert.equal(
      new Date(getZagrebInstantMs("2026-07-15", "17:30")).toISOString(),
      "2026-07-15T15:30:00.000Z"
    );
  });

  it("applies holiday closed and shortened-hours overrides accurately", () => {
    const rules = [
      ...DEFAULT_SCHEDULE_RULES,
      {
        day_type: "holiday_override" as const,
        override_date: "2027-01-01",
        open_time: "00:00",
        close_time: "00:00",
        windows: [],
        note: "31.12. i 1.1. restoran ne radi.",
        is_closed: true,
      },
      {
        day_type: "holiday_override" as const,
        override_date: "2027-01-02",
        open_time: "10:00",
        close_time: "18:00",
        windows: [
          { key: "breakfast", label: "Doručak", start: "10:00", end: "11:00", is_orders: false, meal_period: "breakfast" as const },
          { key: "lunch", label: "Ručak", start: "11:00", end: "18:00", is_orders: false, meal_period: "lunch" as const },
        ],
        note: "Od 2. do 6.1. restoran radi od 10 do 18 sati.",
        is_closed: false,
      },
    ];

    const closedDay = resolveScheduleStatus(rules, new Date("2027-01-01T12:00:00Z"));
    assert.equal(closedDay.isOpen, false);
    assert.equal(closedDay.isHolidayOverride, true);
    assert.equal(closedDay.isClosedAllDay, true);
    assert.equal(closedDay.note, "31.12. i 1.1. restoran ne radi.");
    assert.equal(canConfirmMealPeriod(closedDay, "2027-01-01", "lunch").state, "closed");

    const shortOpen = resolveScheduleStatus(rules, new Date("2027-01-02T12:00:00Z"));
    assert.equal(shortOpen.isOpen, true);
    assert.equal(shortOpen.isHolidayOverride, true);
    assert.equal(shortOpen.isClosedAllDay, false);
    assert.equal(shortOpen.openTime, "10:00");
    assert.equal(shortOpen.closeTime, "18:00");

    const shortClosed = resolveScheduleStatus(rules, new Date("2027-01-02T18:00:00Z"));
    assert.equal(shortClosed.isOpen, false);
    assert.equal(shortClosed.isHolidayOverride, true);
    assert.equal(shortClosed.isClosedAllDay, false);
  });
});

describe("Sliding-window API rate limiter", () => {
  it("blocks requests past the limit and recovers after window expires", () => {
    _resetRateLimitsForTest();
    const t0 = 1_700_000_000_000;
    assert.equal(checkRateLimit("ip:1", 2, 60_000, t0).allowed, true);
    assert.equal(checkRateLimit("ip:1", 2, 60_000, t0 + 1000).allowed, true);
    const blocked = checkRateLimit("ip:1", 2, 60_000, t0 + 2000);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSec >= 57);

    // After 61s window rolls over
    assert.equal(checkRateLimit("ip:1", 2, 60_000, t0 + 61_000).allowed, true);
  });
});

describe("Input sanitization & open-redirect protection", () => {
  it("blocks protocol-relative and backslash open redirects", () => {
    assert.equal(sanitizeSafeRedirectPath("//evil.com"), "/profil");
    assert.equal(sanitizeSafeRedirectPath("/\\evil.com"), "/profil");
    assert.equal(sanitizeSafeRedirectPath("https://evil.com/x"), "/profil");
    assert.equal(sanitizeSafeRedirectPath("/meni?tab=orders"), "/meni?tab=orders");
    assert.equal(sanitizeSafeRedirectPath("/profil"), "/profil");
  });

  it("strips bidi/control/Zalgo chars while keeping Croatian diacritics", () => {
    assert.equal(
      sanitizeUserText("  Čevapi \u202Es lukom\u0000  ", 64),
      "Čevapi s lukom"
    );
    assert.equal(
      sanitizeUserText("Šampinjoni\u0301\u0302\u0303 sa đumbirom", 64),
      "Šampinjoni sa đumbirom"
    );
  });

  it("rejects symbol-only custom dish names that produce empty slugs", () => {
    assert.equal(isValidDishName(sanitizeUserText("!!!", 64)), false);
    assert.equal(isValidDishName(sanitizeUserText("...", 64)), false);
    assert.equal(isValidDishName(sanitizeUserText("Palačinke s nutellom", 64)), true);
  });
});

describe("Historical menu similarity & SCVZ copy-paste detection", () => {
  const baseSatDinner: MenuDayPeriodSnapshot = {
    menu_date: "2026-12-12",
    meal_period: "dinner",
    dishes: [
      { dish_id: "d1", name: "Juha od rajčice", category: "soup", menu_group: "Meni 1" },
      { dish_id: "d2", name: "PiIeći file s roštilja", category: "main", menu_group: "Meni 1" },
      { dish_id: "d3", name: "Riža", category: "side", menu_group: "Meni 1" },
      { dish_id: "d4", name: "Pohana tikvica", category: "main", menu_group: "Vege" },
      { dish_id: "d5", name: "Zelena salata", category: "salad", menu_group: "Meni 1 · Vege" },
      { dish_id: "d6", name: "Kompot od breskve", category: "extra", menu_group: "Meni 1" },
    ],
  };

  it("flags consecutive-day SCVZ copy-paste even with minor typos", () => {
    const sunDinner: MenuDayPeriodSnapshot = {
      menu_date: "2026-12-13",
      meal_period: "dinner",
      dishes: [
        { dish_id: "d1", name: "Juha od rajčice", category: "soup", menu_group: "Meni 1" },
        { dish_id: "d2b", name: "Pileći file s roštilja", category: "main", menu_group: "Meni 1" },
        { dish_id: "d3", name: "Riža", category: "side", menu_group: "Meni 1" },
        { dish_id: "d4b", name: "Pohane tikvice", category: "main", menu_group: "Vege" },
        { dish_id: "d5", name: "Zelena salata", category: "salad", menu_group: "Meni 1 · Vege" },
        { dish_id: "d6", name: "Kompot od breskve", category: "extra", menu_group: "Meni 1" },
      ],
    };

    const match = compareMenuSnapshots(baseSatDinner, sunDinner);
    assert.ok(match);
    assert.equal(match.isSuspectedCopyPaste, true);
    assert.equal(match.daysAgo, 1);
    assert.ok(match.similarityPct >= 95);
    assert.equal(match.diff.length, 2);
    assert.equal(match.diff[0].kind, "swap");
  });

  it("detects historical repeat menu and pairs swapped dishes cleanly", () => {
    const twoWeeksLater: MenuDayPeriodSnapshot = {
      menu_date: "2026-12-26",
      meal_period: "dinner",
      dishes: [
        { dish_id: "d1", name: "Juha od rajčice", category: "soup", menu_group: "Meni 1" },
        { dish_id: "d2", name: "PiIeći file s roštilja", category: "main", menu_group: "Meni 1" },
        { dish_id: "d3_new", name: "Pire krumpir", category: "side", menu_group: "Meni 1" },
        { dish_id: "d4", name: "Pohana tikvica", category: "main", menu_group: "Vege" },
        { dish_id: "d5", name: "Zelena salata", category: "salad", menu_group: "Meni 1 · Vege" },
        { dish_id: "d6", name: "Kompot od breskve", category: "extra", menu_group: "Meni 1" },
      ],
    };

    const matches = findMenuSimilarities(
      [baseSatDinner, twoWeeksLater],
      new Set(["2026-12-26"])
    );
    assert.equal(matches.length, 1);
    assert.equal(matches[0].daysAgo, 14);
    assert.equal(matches[0].isSuspectedCopyPaste, false);
    assert.ok(matches[0].similarityPct >= 70);
    assert.deepEqual(matches[0].diff, [
      { kind: "swap", group: "Meni 1", oldName: "Riža", newName: "Pire krumpir" },
    ]);
  });

  it("avoids false positives on unrelated days sharing only staples", () => {
    const unrelatedDay: MenuDayPeriodSnapshot = {
      menu_date: "2026-12-15",
      meal_period: "dinner",
      dishes: [
        { dish_id: "d1", name: "Juha od rajčice", category: "soup", menu_group: "Meni 1" },
        { dish_id: "x1", name: "Bečki odrezak", category: "main", menu_group: "Meni 1" },
        { dish_id: "x2", name: "Pommes frites", category: "side", menu_group: "Meni 1" },
        { dish_id: "x3", name: "Pohani sir", category: "main", menu_group: "Vege" },
        { dish_id: "d5", name: "Zelena salata", category: "salad", menu_group: "Meni 1 · Vege" },
        { dish_id: "d6", name: "Kompot od breskve", category: "extra", menu_group: "Meni 1" },
      ],
    };

    const match = compareMenuSnapshots(baseSatDinner, unrelatedDay);
    assert.equal(match, null);
  });
});
