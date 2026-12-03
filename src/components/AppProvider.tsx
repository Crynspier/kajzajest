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

interface PublicLivePayload {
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
}

interface MeStatePayload {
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
  refreshLive: (opts?: { includeMe?: boolean; force?: boolean }) => Promise<void>;
  selectMenuDate: (date: string) => void;
  getGpsPosition: () => Promise<GpsResult>;
  getTurnstileToken: () => Promise<string | null>;
  checkInNow: () => Promise<boolean>;
  devSimulateGps: boolean;
  setDevSimulateGps: (v: boolean) => void;
  canDevSimulate: boolean;
  toast: (message: string, tone?: "info" | "success" | "error") => void;
  authReady: boolean;
  themePrefs: ThemePreferences;
  updateThemePrefs: (prefs: ThemePreferences) => void;
}

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          appearance?: "always" | "execute" | "interaction-only";
          theme?: "dark" | "light" | "auto";
          callback?: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";

const AppContext = createContext<AppContextValue | null>(null);

const PERIODS: MealPeriod[] = ["breakfast", "lunch", "dinner", "orders", "all_day"];
const MIN_MANUAL_REFRESH_GAP_MS = 4_000;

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
  const inFlightPublic = useRef<Promise<void> | null>(null);
  const lastPublicFetchAt = useRef(0);
  const realtimeTimer = useRef<number | null>(null);

  // Invisible Cloudflare Turnstile state
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);
  const turnstileTokenRef = useRef<string | null>(null);
  const turnstileWaitersRef = useRef<Array<(token: string | null) => void>>([]);

  const [pub, setPub] = useState<PublicLivePayload>({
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
  });

  const [me, setMe] = useState<MeStatePayload>({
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

  const refreshMeState = useCallback(async () => {
    try {
      const res = await fetch("/api/me-state", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setMe({
        checkIn: data.checkIn ?? { active: false },
        isRegistered: Boolean(data.isRegistered),
        userRatings: data.userRatings ?? {},
        userVotes: data.userVotes ?? {},
      });
    } catch {
      // keep existing state
    }
  }, []);

  const fetchPublicLive = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && now - lastPublicFetchAt.current < MIN_MANUAL_REFRESH_GAP_MS) {
      return;
    }
    if (inFlightPublic.current) {
      return inFlightPublic.current;
    }

    lastPublicFetchAt.current = now;
    const task = (async () => {
      try {
        // Respect Vercel Edge CDN s-maxage=8 cache so spam refreshes never overload Supabase!
        const res = await fetch("/api/live");
        if (!res.ok) return;
        const data = await res.json();
        setPub({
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
        });
        setSelectedDate(
          (prev) => prev ?? data.selectedDate ?? data.schedule?.zagrebDate ?? null
        );
      } catch {
        setPub((prev) => ({ ...prev, loading: false }));
      } finally {
        inFlightPublic.current = null;
      }
    })();

    inFlightPublic.current = task;
    return task;
  }, []);

  const refreshLive = useCallback(
    async (opts?: { includeMe?: boolean; force?: boolean }) => {
      const includeMe = opts?.includeMe ?? true;
      const force = opts?.force ?? true;
      await Promise.all([
        fetchPublicLive(force),
        includeMe ? refreshMeState() : Promise.resolve(),
      ]);
    },
    [fetchPublicLive, refreshMeState]
  );

  // Instant 0ms client-side day switch (full Mon–Sun week is already preloaded!)
  const selectMenuDate = useCallback((date: string) => {
    setSelectedDate(date);
  }, []);

  const live = useMemo<LiveDataState>(() => {
    const activeDate = selectedDate ?? pub.schedule?.zagrebDate ?? null;
    const entries = activeDate
      ? pub.weekEntries.filter((e) => e.menu_date === activeDate)
      : pub.weekEntries;
    const menuChanges = activeDate
      ? pub.weekMenuChanges.filter((c) => c.menu_date === activeDate)
      : pub.weekMenuChanges;
    const mealPermissions: Partial<Record<MealPeriod, MealConfirmPermission>> =
      pub.schedule && activeDate
        ? Object.fromEntries(
            PERIODS.map((p) => [p, canConfirmMealPeriod(pub.schedule!, activeDate, p)])
          )
        : {};

    return {
      loading: pub.loading,
      needsMigration: pub.needsMigration,
      serviceConfigured: pub.serviceConfigured,
      schedule: pub.schedule,
      selectedDate: activeDate,
      weekDays: pub.weekDays,
      lines: pub.lines,
      entries,
      menuChanges,
      pultCatalog: pub.pultCatalog,
      orderCatalog: pub.orderCatalog,
      knownDishes: pub.knownDishes,
      checkIn: me.checkIn,
      isRegistered: me.isRegistered,
      userRatings: me.userRatings,
      userVotes: me.userVotes,
      mealPermissions,
    };
  }, [pub, me, selectedDate]);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  // Load & mount Cloudflare Turnstile (interaction-only / invisible for humans)
  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return;
    let cancelled = false;

    const mountWidget = () => {
      if (cancelled || !window.turnstile || !turnstileContainerRef.current) return;
      if (turnstileWidgetIdRef.current) return;
      turnstileWidgetIdRef.current = window.turnstile.render(
        turnstileContainerRef.current,
        {
          sitekey: TURNSTILE_SITE_KEY,
          appearance: "interaction-only",
          theme: "dark",
          callback: (token: string) => {
            turnstileTokenRef.current = token;
            const waiters = turnstileWaitersRef.current.splice(0);
            for (const resolve of waiters) resolve(token);
          },
          "expired-callback": () => {
            turnstileTokenRef.current = null;
            if (turnstileWidgetIdRef.current) {
              window.turnstile?.reset(turnstileWidgetIdRef.current);
            }
          },
          "error-callback": () => {
            turnstileTokenRef.current = null;
            const waiters = turnstileWaitersRef.current.splice(0);
            for (const resolve of waiters) resolve(null);
          },
        }
      );
    };

    if (window.turnstile) {
      mountWidget();
    } else {
      const existing = document.querySelector<HTMLScriptElement>(
        'script[data-turnstile="true"]'
      );
      if (existing) {
        existing.addEventListener("load", mountWidget, { once: true });
      } else {
        const script = document.createElement("script");
        script.src =
          "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        script.async = true;
        script.defer = true;
        script.dataset.turnstile = "true";
        script.addEventListener("load", mountWidget, { once: true });
        document.head.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
      if (turnstileWidgetIdRef.current) {
        window.turnstile?.remove(turnstileWidgetIdRef.current);
        turnstileWidgetIdRef.current = null;
      }
    };
  }, []);

  const getTurnstileToken = useCallback(async (): Promise<string | null> => {
    if (!TURNSTILE_SITE_KEY) return null;

    if (turnstileTokenRef.current) {
      const token = turnstileTokenRef.current;
      turnstileTokenRef.current = null;
      // Pre-mint next token in background so consecutive votes feel instant
      window.setTimeout(() => {
        if (turnstileWidgetIdRef.current) {
          window.turnstile?.reset(turnstileWidgetIdRef.current);
        }
      }, 50);
      return token;
    }

    if (turnstileWidgetIdRef.current) {
      window.turnstile?.reset(turnstileWidgetIdRef.current);
    }

    return new Promise<string | null>((resolve) => {
      const timer = window.setTimeout(() => {
        turnstileWaitersRef.current = turnstileWaitersRef.current.filter(
          (w) => w !== wrapped
        );
        resolve(null);
      }, 5000);

      const wrapped = (tok: string | null) => {
        window.clearTimeout(timer);
        if (tok) {
          turnstileTokenRef.current = null;
          window.setTimeout(() => {
            if (turnstileWidgetIdRef.current) {
              window.turnstile?.reset(turnstileWidgetIdRef.current);
            }
          }, 50);
        }
        resolve(tok);
      };
      turnstileWaitersRef.current.push(wrapped);
    });
  }, []);

  // Auth bootstrap + visibility-aware Realtime (disconnects when tab is hidden to save Free Tier sockets!)
  // + jittered debounce (1.5s–4.5s) to eliminate Realtime thundering herd!
  useEffect(() => {
    let active = true;
    const supabase = createSupabaseBrowserClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const scheduleJitteredPublicRefresh = () => {
      if (realtimeTimer.current !== null) return; // coalesce burst events
      const jitterMs = 1500 + Math.floor(Math.random() * 3000);
      realtimeTimer.current = window.setTimeout(() => {
        realtimeTimer.current = null;
        if (document.visibilityState === "visible") {
          fetchPublicLive(false);
        }
      }, jitterMs);
    };

    const connectRealtime = () => {
      if (channel || document.visibilityState !== "visible") return;
      channel = supabase
        .channel("kajzajest-live-updates")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "live_line_state" },
          scheduleJitteredPublicRefresh
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "daily_menu_entries" },
          scheduleJitteredPublicRefresh
        )
        .subscribe();
    };

    const disconnectRealtime = () => {
      if (channel) {
        supabase.removeChannel(channel);
        channel = null;
      }
      if (realtimeTimer.current !== null) {
        window.clearTimeout(realtimeTimer.current);
        realtimeTimer.current = null;
      }
    };

    (async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) {
          const captchaToken = await getTurnstileToken();
          await supabase.auth.signInAnonymously(
            captchaToken ? { options: { captchaToken } } : undefined
          );
        }
      } catch {
        // Read-only fallback
      } finally {
        if (active) {
          setAuthReady(true);
          fetchPublicLive(true);
          refreshMeState();
          connectRealtime();
        }
      }
    })();

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchPublicLive(false);
      }
    }, 60_000);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        connectRealtime();
        fetchPublicLive(false);
      } else {
        disconnectRealtime();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
      disconnectRealtime();
    };
  }, [fetchPublicLive, getTurnstileToken, refreshMeState]);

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
      const [gps, turnstileToken] = await Promise.all([
        getGpsPosition(),
        getTurnstileToken(),
      ]);
      const res = await fetch("/api/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...gps, turnstileToken }),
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
      await refreshMeState();
      return true;
    } catch (err) {
      toast(err instanceof Error ? err.message : "GPS nije dostupan.", "error");
      return false;
    }
  }, [getGpsPosition, getTurnstileToken, refreshMeState, toast]);

  const value = useMemo(
    () => ({
      live,
      refreshLive,
      selectMenuDate,
      getGpsPosition,
      getTurnstileToken,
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
      getTurnstileToken,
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

      {TURNSTILE_SITE_KEY && (
        <div
          ref={turnstileContainerRef}
          className="fixed bottom-24 right-3 z-40"
        />
      )}

      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 mx-auto flex max-w-lg flex-col gap-2 px-4 md:bottom-6">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-full border px-4 py-2.5 text-center text-xs font-medium backdrop-blur-md transition-all ${
              t.tone === "error"
                ? "border-[var(--q-red)] bg-[var(--surface)] text-[var(--q-red)]"
                : t.tone === "success"
                  ? "border-[var(--brand-border)] bg-[var(--surface)] text-[var(--brand-fg)]"
                  : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--fg)]"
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
