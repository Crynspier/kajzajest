"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ComputedCrowdState } from "@/lib/algorithms";
import type {
  AvailabilityStatus,
  DishCategory,
  LineCode,
  MealPeriod,
} from "@/lib/constants";
import {
  canConfirmMealPeriod,
  type MealConfirmPermission,
  type ResolvedScheduleStatus,
  type WeekDaySlot,
} from "@/lib/schedule";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  DEFAULT_THEME_PREFS,
  loadThemePrefs,
  saveAndApplyThemePrefs,
  type ThemePreferences,
} from "@/lib/themes";

export interface DishCatalogItem {
  id: string;
  slug: string;
  name: string;
  category: DishCategory;
  is_order_item: boolean;
  historical_avg_rating: number;
  historical_rating_count: number;
}

export interface DailyMenuEntry {
  id: string;
  menu_date: string;
  meal_period: MealPeriod;
  menu_group: string | null;
  source: "official" | "crowdsourced" | "permanent_order";
  availability_status: AvailabilityStatus;
  confidence_score: number;
  available_votes: number;
  low_votes: number;
  sold_out_votes: number;
  today_rating_avg: number;
  today_rating_count: number;
  last_confirmed_at: string | null;
  dish_id: string;
  dish: DishCatalogItem | null;
}

export interface MenuChangeItem {
  id: string;
  menu_date: string;
  meal_period: MealPeriod;
  change_type: "added" | "removed";
  dish_name: string;
  detected_at: string;
}

export interface WeekDayInfo extends WeekDaySlot {
  hasOfficialMenu: boolean;
  changeCount: number;
}

export interface LineStatePayload extends ComputedCrowdState {
  line_code: LineCode;
}

interface RawLivePayload {
  loading: boolean;
  needsMigration: boolean;
  serviceConfigured: boolean;
  schedule: ResolvedScheduleStatus | null;
  weekDays: WeekDayInfo[];
  lines: {
    line_1: LineStatePayload | null;
    line_2: LineStatePayload | null;
  };
  weekEntries: DailyMenuEntry[];
  weekMenuChanges: MenuChangeItem[];
  pultCatalog: DishCatalogItem[];
  orderCatalog: DishCatalogItem[];
  knownDishes: DishCatalogItem[];
  checkIn: { active: boolean; zone?: string; expires_at?: string };
  isRegistered: boolean;
  userRatings: Record<string, number>;
  userVotes: Record<string, "available" | "low" | "sold_out">;
}

export interface LiveDataState {
  loading: boolean;
  needsMigration: boolean;
  serviceConfigured: boolean;
  schedule: ResolvedScheduleStatus | null;
  selectedDate: string | null;
  weekDays: WeekDayInfo[];
  lines: {
    line_1: LineStatePayload | null;
    line_2: LineStatePayload | null;
  };
  entries: DailyMenuEntry[];
  menuChanges: MenuChangeItem[];
  pultCatalog: DishCatalogItem[];
  orderCatalog: DishCatalogItem[];
  knownDishes: DishCatalogItem[];
  checkIn: { active: boolean; zone?: string; expires_at?: string };
  isRegistered: boolean;
  userRatings: Record<string, number>;
  userVotes: Record<string, "available" | "low" | "sold_out">;
  mealPermissions: Partial<Record<MealPeriod, MealConfirmPermission>>;
}

export interface GpsResult {
  lat?: number;
  lng?: number;
  accuracy?: number;
  devSimulate?: boolean;
}

interface ToastItem {
  id: number;
  message: string;
  tone: "info" | "success" | "error";
}

interface AppContextValue {
  live: LiveDataState;
  refreshLive: () => Promise<void>;
  selectMenuDate: (date: string) => void;
  getGpsPosition: () => Promise<GpsResult>;
  checkInNow: () => Promise<boolean>;
  devSimulateGps: boolean;
  setDevSimulateGps: (v: boolean) => void;
  canDevSimulate: boolean;
  toast: (message: string, tone?: "info" | "success" | "error") => void;
  authReady: boolean;
  themePrefs: ThemePreferences;
  updateThemePrefs: (prefs: ThemePreferences) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const PERIODS: MealPeriod[] = ["breakfast", "lunch", "dinner", "orders", "all_day"];

export function AppProvider({ children }: { children: React.ReactNode }) {
  const canDevSimulate =
    process.env.NODE_ENV !== "production" &&
    process.env.NEXT_PUBLIC_DEV_BYPASS_GPS === "true";

  const [devSimulateGps, setDevSimulateGps] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [themePrefs, setThemePrefs] = useState<ThemePreferences>(DEFAULT_THEME_PREFS);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const toastCounter = useRef(0);

  const [raw, setRaw] = useState<RawLivePayload>({
    loading: true,
    needsMigration: false,
    serviceConfigured: true,
    schedule: null,
    weekDays: [],
    lines: { line_1: null, line_2: null },
    weekEntries: [],
    weekMenuChanges: [],
    pultCatalog: [],
    orderCatalog: [],
    knownDishes: [],
    checkIn: { active: false },
    isRegistered: false,
    userRatings: {},
    userVotes: {},
  });

  useEffect(() => {
    const saved = loadThemePrefs();
    setThemePrefs(saved);
    saveAndApplyThemePrefs(saved);
  }, []);

  const updateThemePrefs = useCallback((next: ThemePreferences) => {
    setThemePrefs(next);
    saveAndApplyThemePrefs(next);
  }, []);

  const toast = useCallback(
    (message: string, tone: "info" | "success" | "error" = "info") => {
      const id = ++toastCounter.current;
      setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const refreshLive = useCallback(async () => {
    try {
      const res = await fetch("/api/live", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setRaw({
        loading: false,
        needsMigration: Boolean(data.needsMigration),
        serviceConfigured: data.serviceConfigured !== false,
        schedule: data.schedule ?? null,
        weekDays: data.weekDays ?? [],
        lines: data.lines ?? { line_1: null, line_2: null },
        weekEntries: data.weekEntries ?? data.entries ?? [],
        weekMenuChanges: data.weekMenuChanges ?? data.menuChanges ?? [],
        pultCatalog: data.pultCatalog ?? [],
        orderCatalog: data.orderCatalog ?? [],
        knownDishes: data.knownDishes ?? [],
        checkIn: data.checkIn ?? { active: false },
        isRegistered: Boolean(data.isRegistered),
        userRatings: data.userRatings ?? {},
        userVotes: data.userVotes ?? {},
      });
      setSelectedDate((prev) => prev ?? data.selectedDate ?? data.schedule?.zagrebDate ?? null);
    } catch {
      setRaw((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  // Instant 0ms client-side day switch (full Mon–Sun week is already preloaded!)
  const selectMenuDate = useCallback((date: string) => {
    setSelectedDate(date);
  }, []);

  // Derived view for the currently selected day of the week
  const live = useMemo<LiveDataState>(() => {
    const activeDate = selectedDate ?? raw.schedule?.zagrebDate ?? null;
    const entries = activeDate
      ? raw.weekEntries.filter((e) => e.menu_date === activeDate)
      : raw.weekEntries;
    const menuChanges = activeDate
      ? raw.weekMenuChanges.filter((c) => c.menu_date === activeDate)
      : raw.weekMenuChanges;
    const mealPermissions: Partial<Record<MealPeriod, MealConfirmPermission>> =
      raw.schedule && activeDate
        ? Object.fromEntries(
            PERIODS.map((p) => [p, canConfirmMealPeriod(raw.schedule!, activeDate, p)])
          )
        : {};

    return {
      loading: raw.loading,
      needsMigration: raw.needsMigration,
      serviceConfigured: raw.serviceConfigured,
      schedule: raw.schedule,
      selectedDate: activeDate,
      weekDays: raw.weekDays,
      lines: raw.lines,
      entries,
      menuChanges,
      pultCatalog: raw.pultCatalog,
      orderCatalog: raw.orderCatalog,
      knownDishes: raw.knownDishes,
      checkIn: raw.checkIn,
      isRegistered: raw.isRegistered,
      userRatings: raw.userRatings,
      userVotes: raw.userVotes,
      mealPermissions,
    };
  }, [raw, selectedDate]);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  useEffect(() => {
    let active = true;
    const supabase = createSupabaseBrowserClient();

    (async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) {
          await supabase.auth.signInAnonymously();
        }
      } catch {
        // Read-only fallback if anonymous auth is disabled
      } finally {
        if (active) {
          setAuthReady(true);
          refreshLive();
        }
      }
    })();

    const channel = supabase
      .channel("kajzajest-live-updates")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "live_line_state" },
        () => {
          refreshLive();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "daily_menu_entries" },
        () => {
          refreshLive();
        }
      )
      .subscribe();

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        refreshLive();
      }
    }, 45_000);

    const onFocus = () => {
      if (document.visibilityState === "visible") {
        refreshLive();
      }
    };
    document.addEventListener("visibilitychange", onFocus);

    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onFocus);
      supabase.removeChannel(channel);
    };
  }, [refreshLive]);

  const getGpsPosition = useCallback(async (): Promise<GpsResult> => {
    if (canDevSimulate && devSimulateGps) {
      return { devSimulate: true };
    }

    if (!("geolocation" in navigator)) {
      throw new Error("Ovaj preglednik ne podržava GPS lokaciju.");
    }

    return new Promise<GpsResult>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          });
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            reject(
              new Error(
                "Dozvola za lokaciju je odbijena. Bez GPS-a moguć je samo pregled stanja."
              )
            );
          } else if (err.code === err.TIMEOUT) {
            reject(new Error("Isteklo vrijeme za GPS lokaciju. Pokušaj ponovno."));
          } else {
            reject(new Error("Trenutno nije moguće očitati GPS lokaciju."));
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 10_000,
          maximumAge: 30_000,
        }
      );
    });
  }, [canDevSimulate, devSimulateGps]);

  const checkInNow = useCallback(async (): Promise<boolean> => {
    try {
      const gps = await getGpsPosition();
      const res = await fetch("/api/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(gps),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error ?? "Provjera lokacije nije uspjela.", "error");
        return false;
      }
      toast(
        data.zone === "menza"
          ? `Lokacija potvrđena: U menzi (~${data.distanceMeters} m). Check-in aktivan 2h!`
          : `Lokacija potvrđena: Zona doma (~${data.distanceMeters} m). Check-in aktivan 2h!`,
        "success"
      );
      await refreshLive();
      return true;
    } catch (err) {
      toast(err instanceof Error ? err.message : "GPS nije dostupan.", "error");
      return false;
    }
  }, [getGpsPosition, refreshLive, toast]);

  const value = useMemo(
    () => ({
      live,
      refreshLive,
      selectMenuDate,
      getGpsPosition,
      checkInNow,
      devSimulateGps,
      setDevSimulateGps,
      canDevSimulate,
      toast,
      authReady,
      themePrefs,
      updateThemePrefs,
    }),
    [
      live,
      refreshLive,
      selectMenuDate,
      getGpsPosition,
      checkInNow,
      devSimulateGps,
      canDevSimulate,
      toast,
      authReady,
      themePrefs,
      updateThemePrefs,
    ]
  );

  return (
    <AppContext.Provider value={value}>
      {children}

      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 mx-auto flex max-w-lg flex-col gap-2 px-4">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-xl border px-3.5 py-2.5 text-sm font-medium shadow-lg backdrop-blur-md transition-all ${
              t.tone === "error"
                ? "border-red-500/30 bg-[#1a1112]/95 text-red-200"
                : t.tone === "success"
                  ? "accent-pill bg-[#111518]/95"
                  : "border-white/12 bg-[#141418]/95 text-zinc-100"
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
