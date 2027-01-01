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
import type { MenuSimilarityMatch } from "@/lib/menuSimilarity";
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

export interface WeekDayOverride {
  isClosed: boolean;
  openTime: string;
  closeTime: string;
  note: string | null;
}

export interface WeekDayInfo extends WeekDaySlot {
  hasOfficialMenu: boolean;
  changeCount: number;
  override?: WeekDayOverride | null;
}

export interface LineStatePayload extends ComputedCrowdState {
  line_code: LineCode;
}

export interface HourlyCrowdPoint {
  hour: number;
  avgStage: number;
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
  hourlyCrowd: HourlyCrowdPoint[];
  weekEntries: DailyMenuEntry[];
  weekMenuChanges: MenuChangeItem[];
  weekMenuSimilarities: MenuSimilarityMatch[];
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
  hourlyCrowd: HourlyCrowdPoint[];
  entries: DailyMenuEntry[];
  menuChanges: MenuChangeItem[];
  menuSimilarities: MenuSimilarityMatch[];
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
  ensureAuthSession: () => Promise<boolean>;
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
          "before-interactive-callback"?: () => void;
          "after-interactive-callback"?: () => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
          "timeout-callback"?: () => void;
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

  // On-demand Cloudflare Turnstile state (destroyed immediately after each verification)
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);
  const turnstileQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const turnstileCancelRef = useRef<(() => void) | null>(null);
  const authInitRef = useRef<Promise<boolean> | null>(null);
  const [turnstileInteractive, setTurnstileInteractive] = useState(false);

  const [pub, setPub] = useState<PublicLivePayload>({
    loading: true,
    needsMigration: false,
    serviceConfigured: true,
    schedule: null,
    weekDays: [],
    lines: { line_1: null, line_2: null },
    hourlyCrowd: [],
    weekEntries: [],
    weekMenuChanges: [],
    weekMenuSimilarities: [],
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
          hourlyCrowd: data.hourlyCrowd ?? [],
          weekEntries: data.weekEntries ?? data.entries ?? [],
          weekMenuChanges: data.weekMenuChanges ?? data.menuChanges ?? [],
          weekMenuSimilarities: data.weekMenuSimilarities ?? [],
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
    const menuSimilarities = activeDate
      ? pub.weekMenuSimilarities.filter((s) => s.menu_date === activeDate)
      : pub.weekMenuSimilarities;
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
      hourlyCrowd: pub.hourlyCrowd,
      entries,
      menuChanges,
      menuSimilarities,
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

  // Cleanup Turnstile widget on unmount
  useEffect(() => {
    return () => {
      turnstileCancelRef.current?.();
      if (turnstileWidgetIdRef.current) {
        try {
          window.turnstile?.remove(turnstileWidgetIdRef.current);
        } catch {
          // ignore
        }
        turnstileWidgetIdRef.current = null;
      }
    };
  }, []);

  const ensureTurnstileScript = useCallback((): Promise<boolean> => {
    if (!TURNSTILE_SITE_KEY || typeof window === "undefined") {
      return Promise.resolve(false);
    }
    if (window.turnstile) return Promise.resolve(true);

    return new Promise<boolean>((resolve) => {
      const timeout = window.setTimeout(() => resolve(Boolean(window.turnstile)), 8000);
      const done = () => {
        window.clearTimeout(timeout);
        resolve(Boolean(window.turnstile));
      };

      const existing = document.querySelector<HTMLScriptElement>(
        'script[data-turnstile="true"]'
      );
      if (existing) {
        if (window.turnstile) {
          done();
          return;
        }
        existing.addEventListener("load", done, { once: true });
        existing.addEventListener("error", done, { once: true });
        return;
      }

      const script = document.createElement("script");
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.dataset.turnstile = "true";
      script.addEventListener("load", done, { once: true });
      script.addEventListener("error", done, { once: true });
      document.head.appendChild(script);
    });
  }, []);

  // On-demand single-use token minting:
  // - Invisible for almost all users
  // - Shows floating challenge card ONLY if Cloudflare fires before-interactive-callback
  // - Immediately removes & destroys the widget as soon as human check completes (never stays stuck!)
  const getTurnstileToken = useCallback(async (): Promise<string | null> => {
    if (!TURNSTILE_SITE_KEY) return null;

    const run = async (): Promise<string | null> => {
      const loaded = await ensureTurnstileScript();
      const container = turnstileContainerRef.current;
      if (!loaded || !window.turnstile || !container) return null;

      // Ensure no leftover widget from a prior run
      if (turnstileWidgetIdRef.current) {
        try {
          window.turnstile.remove(turnstileWidgetIdRef.current);
        } catch {
          // ignore
        }
        turnstileWidgetIdRef.current = null;
      }
      container.innerHTML = "";

      const isLightMode = document.documentElement.dataset.theme === "light";

      return new Promise<string | null>((resolve) => {
        let settled = false;
        let timerId: number | null = null;

        const cleanupAndResolve = (token: string | null) => {
          if (settled) return;
          settled = true;
          if (timerId !== null) {
            window.clearTimeout(timerId);
            timerId = null;
          }
          turnstileCancelRef.current = null;
          setTurnstileInteractive(false);
          if (turnstileWidgetIdRef.current) {
            try {
              window.turnstile?.remove(turnstileWidgetIdRef.current);
            } catch {
              // ignore
            }
            turnstileWidgetIdRef.current = null;
          }
          if (turnstileContainerRef.current) {
            turnstileContainerRef.current.innerHTML = "";
          }
          resolve(token);
        };

        turnstileCancelRef.current = () => cleanupAndResolve(null);
        // 10s for silent check; extended to 60s if human click is requested
        timerId = window.setTimeout(() => cleanupAndResolve(null), 10_000);

        try {
          turnstileWidgetIdRef.current = window.turnstile!.render(container, {
            sitekey: TURNSTILE_SITE_KEY,
            appearance: "interaction-only",
            theme: isLightMode ? "light" : "dark",
            callback: (token: string) => cleanupAndResolve(token),
            "before-interactive-callback": () => {
              if (settled) return;
              setTurnstileInteractive(true);
              if (timerId !== null) window.clearTimeout(timerId);
              timerId = window.setTimeout(() => cleanupAndResolve(null), 60_000);
            },
            "after-interactive-callback": () => {
              setTurnstileInteractive(false);
            },
            "expired-callback": () => cleanupAndResolve(null),
            "error-callback": () => cleanupAndResolve(null),
            "timeout-callback": () => cleanupAndResolve(null),
          });
        } catch {
          cleanupAndResolve(null);
        }
      });
    };

    // Serialize Turnstile executions so concurrent requests never overwrite each other's widget
    const next = turnstileQueueRef.current.then(run, run);
    turnstileQueueRef.current = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }, [ensureTurnstileScript]);

  // Lazy on-demand guest session creation: never runs Turnstile or anonymous signup on passive reads!
  const ensureAuthSession = useCallback(async (): Promise<boolean> => {
    const supabase = createSupabaseBrowserClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session) return true;

    if (authInitRef.current) return authInitRef.current;

    const task = (async () => {
      try {
        const captchaToken = await getTurnstileToken();
        const { data, error } = await supabase.auth.signInAnonymously(
          captchaToken ? { options: { captchaToken } } : undefined
        );
        if (error || !data.session) return false;
        await refreshMeState();
        return true;
      } catch {
        return false;
      } finally {
        authInitRef.current = null;
      }
    })();

    authInitRef.current = task;
    return task;
  }, [getTurnstileToken, refreshMeState]);

  // Fast initial load: fetch public /api/live immediately without waiting on Turnstile or guest signup.
  // Visibility-aware Realtime connects after initial render and disconnects when tab is hidden.
  useEffect(() => {
    let active = true;
    const supabase = createSupabaseBrowserClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let realtimeStartTimer: number | null = null;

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
      if (realtimeStartTimer !== null) {
        window.clearTimeout(realtimeStartTimer);
        realtimeStartTimer = null;
      }
      if (channel) {
        supabase.removeChannel(channel);
        channel = null;
      }
      if (realtimeTimer.current !== null) {
        window.clearTimeout(realtimeTimer.current);
        realtimeTimer.current = null;
      }
    };

    // 1. Immediately load public queue & menu data (zero auth/Turnstile blocking!)
    fetchPublicLive(true);

    // 2. Check existing local session only; never trigger Turnstile on page load
    (async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (active && session) {
          refreshMeState();
        }
      } catch {
        // Read-only fallback
      } finally {
        if (active) {
          setAuthReady(true);
        }
      }
    })();

    // 3. Connect Realtime after initial paint settles
    realtimeStartTimer = window.setTimeout(() => {
      realtimeStartTimer = null;
      if (active) connectRealtime();
    }, 1500);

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
  }, [fetchPublicLive, refreshMeState]);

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
      const hasSession = await ensureAuthSession();
      if (!hasSession) {
        toast("Nije moguće pokrenuti sesiju. Pokušaj ponovno.", "error");
        return false;
      }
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
          ? `Lokacija potvrđena (~${data.distanceMeters} m). Ocjenjivanje otključano 45 min.`
          : `Lokacija potvrđena: Zona doma (~${data.distanceMeters} m). Ocjenjivanje otključano 45 min.`,
        "success"
      );
      await refreshMeState();
      return true;
    } catch (err) {
      toast(err instanceof Error ? err.message : "GPS nije dostupan.", "error");
      return false;
    }
  }, [ensureAuthSession, getGpsPosition, getTurnstileToken, refreshMeState, toast]);

  const value = useMemo(
    () => ({
      live,
      refreshLive,
      selectMenuDate,
      getGpsPosition,
      getTurnstileToken,
      ensureAuthSession,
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
      ensureAuthSession,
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

      {TURNSTILE_SITE_KEY && authReady && (
        <aside
          aria-hidden={!turnstileInteractive}
          className={
            turnstileInteractive
              ? "fixed bottom-20 right-3 z-50 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-3 text-[var(--fg)] shadow-xl md:bottom-5 md:right-5"
              : "pointer-events-none fixed bottom-24 right-3 -z-10 opacity-0"
          }
        >
          {turnstileInteractive && (
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="font-mono-num text-[11px] text-[var(--fg-muted)]">
                Sigurnosna provjera
              </span>
              <button
                type="button"
                onClick={() => turnstileCancelRef.current?.()}
                aria-label="Zatvori provjeru"
                className="rounded-full px-1.5 py-0.5 font-mono-num text-xs text-[var(--fg-subtle)] hover:text-[var(--fg)]"
              >
                ×
              </button>
            </div>
          )}
          <div ref={turnstileContainerRef} />
        </aside>
      )}

      {toasts.length > 0 && (
        <aside role="status" aria-live="polite" className="toast-stack">
          {toasts.map((t) => (
            <p
              key={t.id}
              className={`toast-item pointer-events-auto rounded-full border px-4 py-2.5 text-center text-xs font-medium backdrop-blur-md ${
                t.tone === "error"
                  ? "border-[var(--q-red)] bg-[var(--surface)] text-[var(--q-red)]"
                  : t.tone === "success"
                    ? "border-[var(--brand-border)] bg-[var(--surface)] text-[var(--brand-fg)]"
                    : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--fg)]"
              }`}
            >
              {t.message}
            </p>
          ))}
        </aside>
      )}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
