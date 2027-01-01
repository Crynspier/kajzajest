import type { MealPeriod } from "./constants";

export interface ScheduleWindow {
  key: string;
  label: string;
  start: string; // HH:MM
  end: string; // HH:MM
  is_orders: boolean;
  meal_period: MealPeriod;
}

export interface ScheduleRuleRow {
  day_type: "weekday" | "saturday" | "sunday" | "holiday_override";
  override_date: string | null;
  open_time: string;
  close_time: string;
  windows: ScheduleWindow[];
  note: string | null;
  is_closed: boolean;
}

export interface OrderWindowStatus {
  active: boolean;
  current: ScheduleWindow | null;
  next: ScheduleWindow | null;
  minutesUntilEnd: number | null;
  minutesUntilNext: number | null;
}

export interface ResolvedScheduleStatus {
  zagrebDate: string; // YYYY-MM-DD
  zagrebTime: string; // HH:MM
  dayOfWeek: number; // 0 = Sun, 1 = Mon ... 6 = Sat
  slot15m: number; // 0..95
  isOpen: boolean;
  isHolidayOverride: boolean;
  isClosedAllDay: boolean;
  openTime: string;
  closeTime: string;
  activeWindow: ScheduleWindow | null; // Active continuous meal (Doručak / Ručak / Večera)
  nextWindow: ScheduleWindow | null; // Next continuous meal
  allWindows: ScheduleWindow[];
  orders: OrderWindowStatus; // Independent order availability overlay (08-10:30, 15-17:30, 20-21)
  minutesUntilNext: number | null;
  minutesUntilCurrentEnds: number | null;
  defaultMealTab: Exclude<MealPeriod, "all_day">;
  note: string | null;
}

export interface WeekDaySlot {
  date: string; // YYYY-MM-DD
  shortLabel: string; // Pon, Uto, ...
  dayNum: string; // 02
  isToday: boolean;
}

export interface MealConfirmPermission {
  allowed: boolean;
  state: "active" | "past_window" | "future_window" | "past_day" | "future_day" | "closed";
  reason: string | null;
}

export const DEFAULT_SCHEDULE_RULES: ScheduleRuleRow[] = [
  {
    day_type: "weekday",
    override_date: null,
    open_time: "08:00",
    close_time: "22:00",
    note: "Radni dan 08:00 – 22:00",
    is_closed: false,
    windows: [
      // Continuous meal periods (Doručak -> Ručak -> Večera)
      {
        key: "breakfast",
        label: "Doručak",
        start: "08:00",
        end: "11:00",
        is_orders: false,
        meal_period: "breakfast",
      },
      {
        key: "lunch",
        label: "Ručak",
        start: "11:00",
        end: "18:00",
        is_orders: false,
        meal_period: "lunch",
      },
      {
        key: "dinner",
        label: "Večera",
        start: "18:00",
        end: "22:00",
        is_orders: false,
        meal_period: "dinner",
      },
      // Order availability sub-windows (active alongside the current meal)
      {
        key: "orders_morning",
        label: "Narudžbe (doručak)",
        start: "08:00",
        end: "10:45",
        is_orders: true,
        meal_period: "orders",
      },
      {
        key: "orders_afternoon",
        label: "Narudžbe (ručak)",
        start: "15:00",
        end: "17:30",
        is_orders: true,
        meal_period: "orders",
      },
      {
        key: "orders_evening",
        label: "Narudžbe (večera)",
        start: "20:00",
        end: "21:00",
        is_orders: true,
        meal_period: "orders",
      },
    ],
  },
  {
    day_type: "saturday",
    override_date: null,
    open_time: "09:00",
    close_time: "22:00",
    note: "Subota 09:00 – 22:00",
    is_closed: false,
    windows: [
      {
        key: "breakfast",
        label: "Doručak",
        start: "09:00",
        end: "11:00",
        is_orders: false,
        meal_period: "breakfast",
      },
      {
        key: "lunch",
        label: "Ručak",
        start: "11:00",
        end: "18:00",
        is_orders: false,
        meal_period: "lunch",
      },
      {
        key: "dinner",
        label: "Večera",
        start: "18:00",
        end: "22:00",
        is_orders: false,
        meal_period: "dinner",
      },
      {
        key: "orders_morning",
        label: "Narudžbe (doručak)",
        start: "09:00",
        end: "10:45",
        is_orders: true,
        meal_period: "orders",
      },
      {
        key: "orders_afternoon",
        label: "Narudžbe (ručak)",
        start: "15:00",
        end: "17:30",
        is_orders: true,
        meal_period: "orders",
      },
      {
        key: "orders_evening",
        label: "Narudžbe (večera)",
        start: "20:00",
        end: "21:00",
        is_orders: true,
        meal_period: "orders",
      },
    ],
  },
  {
    day_type: "sunday",
    override_date: null,
    open_time: "10:00",
    close_time: "22:00",
    note: "Nedjelja 10:00 – 22:00",
    is_closed: false,
    windows: [
      {
        key: "breakfast",
        label: "Doručak",
        start: "10:00",
        end: "11:00",
        is_orders: false,
        meal_period: "breakfast",
      },
      {
        key: "lunch",
        label: "Ručak",
        start: "11:00",
        end: "18:00",
        is_orders: false,
        meal_period: "lunch",
      },
      {
        key: "dinner",
        label: "Večera",
        start: "18:00",
        end: "22:00",
        is_orders: false,
        meal_period: "dinner",
      },
      {
        key: "orders_afternoon",
        label: "Narudžbe (ručak)",
        start: "15:00",
        end: "17:30",
        is_orders: true,
        meal_period: "orders",
      },
      {
        key: "orders_evening",
        label: "Narudžbe (večera)",
        start: "20:00",
        end: "21:00",
        is_orders: true,
        meal_period: "orders",
      },
    ],
  },
];

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

/**
 * Normalizes legacy DB schedule rows (where lunch ended at 15:00 and orders were a separate gap)
 * into continuous meal windows (Doručak -> Ručak -> Večera) + parallel order windows.
 */
function splitAndNormalizeWindows(
  rawWindows: ScheduleWindow[],
  openTime: string,
  closeTime: string
): { mealWindows: ScheduleWindow[]; orderWindows: ScheduleWindow[] } {
  const orderWindows = rawWindows
    .filter((w) => w.is_orders || w.meal_period === "orders")
    .map((w) => {
      // Normalize legacy 10:30 morning order window to official SCVZ 10:45 cutoff
      if (toMinutes(w.start) <= 9 * 60 && w.end === "10:30") {
        return { ...w, end: "10:45", label: "Narudžbe (doručak)", meal_period: "orders" as MealPeriod };
      }
      return w;
    })
    .sort((a, b) => toMinutes(a.start) - toMinutes(b.start));

  const CLEAN_MEAL_LABELS: Record<string, string> = {
    breakfast: "Doručak",
    lunch: "Ručak",
    dinner: "Večera",
  };

  const mealWindows = rawWindows
    .filter((w) => ["breakfast", "lunch", "dinner"].includes(w.meal_period))
    .map((w) => ({
      ...w,
      label: CLEAN_MEAL_LABELS[w.meal_period] ?? w.label,
      is_orders: false,
    }))
    .sort((a, b) => toMinutes(a.start) - toMinutes(b.start));

  // Ensure continuous meal spans: each meal runs right up until the next meal starts (or closeTime)
  for (let i = 0; i < mealWindows.length; i++) {
    const nextMeal = mealWindows[i + 1];
    if (nextMeal && toMinutes(mealWindows[i].end) < toMinutes(nextMeal.start)) {
      mealWindows[i] = { ...mealWindows[i], end: nextMeal.start };
    } else if (!nextMeal && toMinutes(mealWindows[i].end) < toMinutes(closeTime)) {
      mealWindows[i] = { ...mealWindows[i], end: closeTime };
    }
  }

  // Ensure breakfast start matches openTime if present
  if (mealWindows[0] && mealWindows[0].meal_period === "breakfast") {
    mealWindows[0] = { ...mealWindows[0], start: openTime };
  }

  return { mealWindows, orderWindows };
}

export function getZagrebParts(now: Date) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Zagreb",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hour12: false,
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(now).map((p) => [p.type, p.value])
  );
  const hour = Number(parts.hour === "24" ? "0" : parts.hour);
  const minute = Number(parts.minute);
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return {
    zagrebDate: `${parts.year}-${parts.month}-${parts.day}`,
    zagrebTime: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    hour,
    minute,
    totalMinutes: hour * 60 + minute,
    dayOfWeek: weekdayMap[parts.weekday] ?? 1,
    slot15m: hour * 4 + Math.floor(minute / 15),
  };
}

/**
 * Converts a Europe/Zagreb wall-clock date + time (YYYY-MM-DD, HH:MM) into an exact UTC epoch ms,
 * handling both CET (+01:00) and CEST (+02:00) daylight-saving offsets accurately.
 */
export function getZagrebInstantMs(zagrebDate: string, hhmm = "00:00"): number {
  const [y, m, d] = zagrebDate.split("-").map(Number);
  const [hh, mm] = hhmm.split(":").map(Number);
  const guessUtc = Date.UTC(y || 2026, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);

  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Zagreb",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const partsAtGuess = Object.fromEntries(
    fmt.formatToParts(new Date(guessUtc)).map((p) => [p.type, p.value])
  );
  const gh = Number(partsAtGuess.hour === "24" ? "0" : partsAtGuess.hour);
  const gUtcReinterp = Date.UTC(
    Number(partsAtGuess.year),
    Number(partsAtGuess.month) - 1,
    Number(partsAtGuess.day),
    gh,
    Number(partsAtGuess.minute),
    0,
    0
  );
  const offsetMs = gUtcReinterp - guessUtc;
  const refined = guessUtc - offsetMs;

  // Second pass handles the rare instant right around a DST transition boundary
  const partsRefined = Object.fromEntries(
    fmt.formatToParts(new Date(refined)).map((p) => [p.type, p.value])
  );
  const rh = Number(partsRefined.hour === "24" ? "0" : partsRefined.hour);
  const rUtcReinterp = Date.UTC(
    Number(partsRefined.year),
    Number(partsRefined.month) - 1,
    Number(partsRefined.day),
    rh,
    Number(partsRefined.minute),
    0,
    0
  );
  const offsetMs2 = rUtcReinterp - refined;
  return guessUtc - offsetMs2;
}

/**
 * Returns the exact UTC ISO string for Europe/Zagreb 00:00:00 on the given YYYY-MM-DD date.
 */
export function getZagrebMidnightIso(zagrebDate: string): string {
  return new Date(getZagrebInstantMs(zagrebDate, "00:00")).toISOString();
}

export function resolveScheduleStatus(
  rules: ScheduleRuleRow[],
  now = new Date()
): ResolvedScheduleStatus {
  const z = getZagrebParts(now);
  const activeRules = rules.length > 0 ? rules : DEFAULT_SCHEDULE_RULES;

  const override = activeRules.find(
    (r) => r.day_type === "holiday_override" && r.override_date === z.zagrebDate
  );
  const dayType =
    z.dayOfWeek === 6 ? "saturday" : z.dayOfWeek === 0 ? "sunday" : "weekday";
  const rule =
    override ??
    activeRules.find((r) => r.day_type === dayType) ??
    DEFAULT_SCHEDULE_RULES[0];

  const openMin = toMinutes(rule.open_time);
  const closeMin = toMinutes(rule.close_time);
  const isOpen =
    !rule.is_closed && z.totalMinutes >= openMin && z.totalMinutes < closeMin;

  const { mealWindows, orderWindows } = rule.is_closed
    ? { mealWindows: [], orderWindows: [] }
    : splitAndNormalizeWindows(rule.windows, rule.open_time, rule.close_time);

  let activeWindow: ScheduleWindow | null = null;
  let nextWindow: ScheduleWindow | null = null;

  for (const w of mealWindows) {
    const s = toMinutes(w.start);
    const e = toMinutes(w.end);
    if (z.totalMinutes >= s && z.totalMinutes < e) {
      activeWindow = w;
    } else if (z.totalMinutes < s && !nextWindow) {
      nextWindow = w;
    }
  }

  let activeOrderWindow: ScheduleWindow | null = null;
  let nextOrderWindow: ScheduleWindow | null = null;

  for (const w of orderWindows) {
    const s = toMinutes(w.start);
    const e = toMinutes(w.end);
    if (z.totalMinutes >= s && z.totalMinutes < e) {
      activeOrderWindow = w;
    } else if (z.totalMinutes < s && !nextOrderWindow) {
      nextOrderWindow = w;
    }
  }

  const minutesUntilNext = nextWindow
    ? Math.max(0, toMinutes(nextWindow.start) - z.totalMinutes)
    : null;
  const minutesUntilCurrentEnds = activeWindow
    ? Math.max(0, toMinutes(activeWindow.end) - z.totalMinutes)
    : null;

  const orders: OrderWindowStatus = {
    active: isOpen && Boolean(activeOrderWindow),
    current: activeOrderWindow,
    next: nextOrderWindow,
    minutesUntilEnd: activeOrderWindow
      ? Math.max(0, toMinutes(activeOrderWindow.end) - z.totalMinutes)
      : null,
    minutesUntilNext: nextOrderWindow
      ? Math.max(0, toMinutes(nextOrderWindow.start) - z.totalMinutes)
      : null,
  };

  let defaultMealTab: Exclude<MealPeriod, "all_day"> = "lunch";
  if (activeWindow && activeWindow.meal_period !== "all_day") {
    defaultMealTab = activeWindow.meal_period;
  } else if (z.totalMinutes < 11 * 60) {
    defaultMealTab = "breakfast";
  } else if (z.totalMinutes < 18 * 60) {
    defaultMealTab = "lunch";
  } else {
    defaultMealTab = "dinner";
  }

  return {
    zagrebDate: z.zagrebDate,
    zagrebTime: z.zagrebTime,
    dayOfWeek: z.dayOfWeek,
    slot15m: z.slot15m,
    isOpen,
    isHolidayOverride: Boolean(override),
    isClosedAllDay: Boolean(rule.is_closed),
    openTime: rule.open_time,
    closeTime: rule.close_time,
    activeWindow,
    nextWindow,
    allWindows: [...mealWindows, ...orderWindows],
    orders,
    minutesUntilNext,
    minutesUntilCurrentEnds,
    defaultMealTab,
    note: rule.note,
  };
}

const WEEKDAY_SHORT = ["Pon", "Uto", "Sri", "Čet", "Pet", "Sub", "Ned"] as const;

export function getCurrentWeekDays(zagrebDate: string): WeekDaySlot[] {
  const [y, m, d] = zagrebDate.split("-").map(Number);
  const utc = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const jsDow = utc.getUTCDay();
  const offsetToMonday = jsDow === 0 ? -6 : 1 - jsDow;
  const monday = new Date(utc.getTime() + offsetToMonday * 86_400_000);

  return WEEKDAY_SHORT.map((shortLabel, idx) => {
    const dt = new Date(monday.getTime() + idx * 86_400_000);
    const iso = dt.toISOString().slice(0, 10);
    return {
      date: iso,
      shortLabel,
      dayNum: iso.slice(8, 10),
      isToday: iso === zagrebDate,
    };
  });
}

export function canConfirmMealPeriod(
  schedule: ResolvedScheduleStatus,
  targetDate: string,
  mealPeriod: MealPeriod
): MealConfirmPermission {
  if (targetDate < schedule.zagrebDate) {
    return {
      allowed: false,
      state: "past_day",
      reason: "Prošli dan: prikazuje se samo zabilježeno stanje.",
    };
  }
  if (targetDate > schedule.zagrebDate) {
    return {
      allowed: false,
      state: "future_day",
      reason: "Budući dan: potvrđivanje je moguće tek na taj dan.",
    };
  }
  if (!schedule.isOpen) {
    return {
      allowed: false,
      state: "closed",
      reason: schedule.isClosedAllDay
        ? "Menza danas ne radi (blagdan / neradni dan)."
        : "Menza je trenutno zatvorena.",
    };
  }
  if (mealPeriod === "all_day") {
    return { allowed: true, state: "active", reason: null };
  }

  // Orders are allowed strictly during order windows (08:00-10:30, 15:00-17:30, 20:00-21:00)
  if (mealPeriod === "orders") {
    if (schedule.orders.active) {
      return { allowed: true, state: "active", reason: null };
    }
    if (schedule.orders.next) {
      return {
        allowed: false,
        state: "future_window",
        reason: `Narudžbe trenutno nisu otvorene. Idući termin narudžbi je u ${schedule.orders.next.start}–${schedule.orders.next.end}.`,
      };
    }
    return {
      allowed: false,
      state: "past_window",
      reason: "Narudžbe za danas su završene (prikaz potvrđenog stanja).",
    };
  }

  // Continuous meal periods (Doručak 08-11, Ručak 11-18, Večera 18-close)
  if (schedule.activeWindow?.meal_period === mealPeriod) {
    return { allowed: true, state: "active", reason: null };
  }

  const nowMin = toMinutes(schedule.zagrebTime);
  const matchingMeal = schedule.allWindows.find(
    (w) => !w.is_orders && w.meal_period === mealPeriod
  );
  if (matchingMeal && toMinutes(matchingMeal.start) > nowMin) {
    return {
      allowed: false,
      state: "future_window",
      reason: `Potvrđivanje se otvara u ${matchingMeal.start} kad krene ${matchingMeal.label.toLowerCase()}.`,
    };
  }

  return {
    allowed: false,
    state: "past_window",
    reason: "Završen termin: možeš vidjeti što je bilo potvrđeno, ali ne i mijenjati.",
  };
}
