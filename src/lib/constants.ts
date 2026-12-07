export const MENZA_COORDS = {
  lat: 46.3091,
  lng: 16.34792,
  address: "Julija Merlića 9, 42000 Varaždin",
} as const;

export const GPS_RULES = {
  MENZA_RADIUS_M: 50,
  DOM_RADIUS_M: 200,
  MAX_ACCURACY_M: 150,
  MENZA_WEIGHT_MULTIPLIER: 1.0,
  DOM_WEIGHT_MULTIPLIER: 0.5,
  CHECKIN_WINDOW_MINUTES: 45,
} as const;

export const COOLDOWN_MINUTES = {
  CROWD_REPORT: 15,
  DISH_VOTE: 20,
} as const;

export const POINTS = {
  CROWD_CONSENSUS: 10,
  FIRST_IN_SLOT_BONUS: 15,
  DISH_VOTE_CONFIRMED: 5,
  DISH_RATING: 5,
  MAX_RATED_DISHES_REWARDED_PER_DAY: 3,
  DAILY_CAP: 80,
} as const;

export type QueueStage = 0 | 1 | 2 | 3;
export type LineCode = "line_1" | "line_2";
export type Line2Mode = "closed" | "orders" | "both_open";
export type GpsZone = "menza" | "dom";
export const FACULTIES = ["foi", "sjever", "gfv", "ttf", "other"] as const;
export type Faculty = (typeof FACULTIES)[number];
export type MealPeriod = "breakfast" | "lunch" | "dinner" | "orders" | "all_day";
export type DishCategory =
  | "soup"
  | "main"
  | "side"
  | "salad"
  | "dessert"
  | "fruit"
  | "bakery"
  | "order_morning"
  | "order_hot"
  | "extra";
export type AvailabilityStatus = "available" | "low" | "sold_out" | "unconfirmed";
export type ConfidenceLabel = "high" | "medium" | "low" | "estimate";

export const QUEUE_STAGES: Record<
  QueueStage,
  {
    stage: QueueStage;
    label: string;
    shortLabel: string;
    waitLow: number;
    waitHigh: number;
    waitText: string;
    tone: "green" | "lime" | "amber" | "red";
  }
> = {
  0: {
    stage: 0,
    label: "Odmah na pultu",
    shortLabel: "Prazno",
    waitLow: 0,
    waitHigh: 3,
    waitText: "0–3 min",
    tone: "green",
  },
  1: {
    stage: 1,
    label: "Do tacni",
    shortLabel: "Umjereno",
    waitLow: 5,
    waitHigh: 10,
    waitText: "5–10 min",
    tone: "lime",
  },
  2: {
    stage: 2,
    label: "Do ulaznih vrata",
    shortLabel: "Gužva",
    waitLow: 10,
    waitHigh: 18,
    waitText: "10–18 min",
    tone: "amber",
  },
  3: {
    stage: 3,
    label: "Vani ispred ulaza",
    shortLabel: "Krcato",
    waitLow: 20,
    waitHigh: 30,
    waitText: "20+ min",
    tone: "red",
  },
};

export const LINE_2_MODES: Record<
  Line2Mode,
  { code: Line2Mode; label: string; description: string }
> = {
  closed: {
    code: "closed",
    label: "Zatvoreno",
    description: "Radi samo glavni red (Red 1)",
  },
  orders: {
    code: "orders",
    label: "Red za narudžbe",
    description: "Pizza i jela po narudžbi (čeka se priprema)",
  },
  both_open: {
    code: "both_open",
    label: "Otvorena oba reda",
    description: "Oba reda rade paralelno zbog gužve",
  },
};

export const FACULTY_LABELS: Record<Faculty, { label: string; short: string }> = {
  foi: { label: "Fakultet organizacije i informatike (FOI)", short: "FOI" },
  sjever: { label: "Sveučilište Sjever", short: "Sjever" },
  gfv: { label: "Geotehnički fakultet (GFV)", short: "GFV" },
  ttf: { label: "Tekstilno-tehnološki fakultet (TTF)", short: "TTF" },
  other: { label: "Ostalo", short: "Ostalo" },
};

export const CATEGORY_LABELS: Record<DishCategory, string> = {
  soup: "Juhe",
  main: "Glavna jela",
  side: "Prilozi",
  salad: "Salate",
  dessert: "Kolači",
  fruit: "Voće",
  bakery: "Peciva & Ekstra",
  order_morning: "Jutarnje narudžbe",
  order_hot: "Topla jela po narudžbi",
  extra: "Dodatno na pultu",
};

export const USER_LEVELS = [
  { level: 1, minPoints: 0, title: "Brucoš u redu" },
  { level: 2, minPoints: 80, title: "Redovni gost" },
  { level: 3, minPoints: 220, title: "Poznavatelj linije" },
  { level: 4, minPoints: 500, title: "Menza veteran" },
  { level: 5, minPoints: 1000, title: "Legenda menze" },
] as const;
