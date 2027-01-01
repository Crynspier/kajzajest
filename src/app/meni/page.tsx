"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { type DailyMenuEntry, useApp } from "@/components/AppProvider";
import { BottomSheet } from "@/components/BottomSheet";
import { DishRow } from "@/components/DishRow";
import { GroupedMenuList } from "@/components/GroupedMenuList";
import { OrdersCountdown } from "@/components/OrdersCountdown";
import {
  IconCheck,
  IconLock,
  IconPlus,
  IconSearch,
} from "@/components/Icons";
import { slugifyDishName } from "@/lib/algorithms";
import type { MealPeriod } from "@/lib/constants";

type MenuTab = Exclude<MealPeriod, "all_day">;

const TABS: { key: MenuTab; label: string; hours: string }[] = [
  { key: "breakfast", label: "Doručak", hours: "08:00–10:45" },
  { key: "lunch", label: "Ručak", hours: "11:00–18:00" },
  { key: "dinner", label: "Večera", hours: "18:00–22:00" },
  { key: "orders", label: "Narudžbe", hours: "08–10:45 · 15–17:30 · 20–21" },
];

const CRO_WEEKDAYS = [
  "Nedjelja",
  "Ponedjeljak",
  "Utorak",
  "Srijeda",
  "Četvrtak",
  "Petak",
  "Subota",
] as const;

const CRO_MONTHS = [
  "siječnja",
  "veljače",
  "ožujka",
  "travnja",
  "svibnja",
  "lipnja",
  "srpnja",
  "kolovoza",
  "rujna",
  "listopada",
  "studenoga",
  "prosinca",
] as const;

function formatCroatianDate(iso: string | null | undefined): string {
  if (!iso) return "Danas";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = CRO_WEEKDAYS[dt.getUTCDay()];
  const mon = CRO_MONTHS[m - 1] ?? "";
  return `${dow}, ${d}. ${mon}`;
}

function formatDaysAgoHr(days: number): string {
  if (days % 10 === 1 && days % 100 !== 11) return `${days} dan`;
  return `${days} dana`;
}

export default function MeniPage() {
  const {
    live,
    selectMenuDate,
    getGpsPosition,
    getTurnstileToken,
    ensureAuthSession,
    refreshLive,
    toast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<MenuTab>("lunch");
  const [tabInitialized, setTabInitialized] = useState(false);
  const [search, setSearch] = useState("");

  // Bottom sheet: Add off-menu / other-day line dish (main / side / extra)
  const [lineSheetOpen, setLineSheetOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [selectedKnownDishId, setSelectedKnownDishId] = useState<string | null>(
    null
  );
  const [customCategory, setCustomCategory] = useState<"main" | "side" | "extra">(
    "main"
  );

  // Bottom sheet: Orders picker
  const [orderSheetOpen, setOrderSheetOpen] = useState(false);
  const [selectedOrderDishId, setSelectedOrderDishId] = useState("");
  const [selectedOrderVote, setSelectedOrderVote] = useState<
    "available" | "low" | "sold_out"
  >("available");

  // Bottom sheet: Pult multi-select (Kolači, Voće, Peciva) + custom pult item
  const [pultSheetOpen, setPultSheetOpen] = useState(false);
  const [pultSheetCat, setPultSheetCat] = useState<"dessert" | "fruit" | "bakery">(
    "dessert"
  );
  const [pendingPultIds, setPendingPultIds] = useState<string[]>([]);
  const [customPultName, setCustomPultName] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [similaritySheetOpen, setSimilaritySheetOpen] = useState(false);

  useEffect(() => {
    if (tabInitialized) return;
    if (typeof window !== "undefined") {
      const qTab = new URLSearchParams(window.location.search).get("tab");
      if (qTab && ["breakfast", "lunch", "dinner", "orders"].includes(qTab)) {
        setActiveTab(qTab as MenuTab);
        setTabInitialized(true);
        return;
      }
    }
    if (live.schedule?.defaultMealTab) {
      setActiveTab(live.schedule.defaultMealTab);
      setTabInitialized(true);
    }
  }, [live.schedule, tabInitialized]);

  const isViewingToday =
    !live.selectedDate || live.selectedDate === live.schedule?.zagrebDate;
  const tabPermission = live.mealPermissions[activeTab];
  const pultPermission = live.mealPermissions.all_day;
  const canConfirmTab = tabPermission ? tabPermission.allowed : false;
  const canConfirmPult = pultPermission ? pultPermission.allowed : false;
  const canAddNewItems = live.isRegistered;

  const activeTabMeta = TABS.find((t) => t.key === activeTab)!;

  // Official dishes for active tab (keep official meal desserts in their meal period!)
  const officialTabEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return live.entries.filter((e) => {
      if (e.meal_period === "all_day") return false;
      if (e.meal_period !== activeTab) return false;
      if (e.source === "crowdsourced" && activeTab !== "orders") return false;
      if (!q) return true;
      return (e.dish?.name ?? "").toLowerCase().includes(q);
    });
  }, [live.entries, activeTab, search]);

  // Off-menu / student-added line dishes for this meal (plus legacy all_day non-pult extras)
  const extraLineEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return live.entries.filter((e) => {
      if (
        e.meal_period === "all_day" &&
        e.dish &&
        ["dessert", "fruit", "bakery"].includes(e.dish.category)
      ) {
        return false;
      }
      const isMealExtra =
        activeTab !== "orders" &&
        e.meal_period === activeTab &&
        e.source === "crowdsourced";
      const isAllDayExtra = activeTab !== "orders" && e.meal_period === "all_day";
      if (!isMealExtra && !isAllDayExtra) return false;
      if (!q) return true;
      return (e.dish?.name ?? "").toLowerCase().includes(q);
    });
  }, [live.entries, activeTab, search]);

  // All reported pult entries (all_day dessert / fruit / bakery)
  const pultEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return live.entries.filter((e) => {
      if (
        e.meal_period !== "all_day" ||
        !e.dish ||
        !["dessert", "fruit", "bakery"].includes(e.dish.category)
      ) {
        return false;
      }
      if (!q) return true;
      return e.dish.name.toLowerCase().includes(q);
    });
  }, [live.entries, search]);

  const pultEntriesByDishId = useMemo(() => {
    const map = new Map<string, DailyMenuEntry>();
    for (const e of live.entries) {
      if (
        e.meal_period === "all_day" &&
        e.dish &&
        ["dessert", "fruit", "bakery"].includes(e.dish.category)
      ) {
        map.set(e.dish_id, e);
      }
    }
    return map;
  }, [live.entries]);

  const tabChanges = useMemo(
    () =>
      live.menuChanges.filter((c) =>
        activeTab === "orders" ? false : c.meal_period === activeTab
      ),
    [live.menuChanges, activeTab]
  );

  const tabSimilarity = useMemo(
    () =>
      activeTab === "orders"
        ? null
        : live.menuSimilarities.find((s) => s.meal_period === activeTab) ?? null,
    [live.menuSimilarities, activeTab]
  );

  // Known SCVZ dishes from other days (excluding pult categories & dishes already listed in this tab)
  const matchingKnownDishes = useMemo(() => {
    const existingIds = new Set(
      live.entries
        .filter((e) => e.meal_period === activeTab || e.meal_period === "all_day")
        .map((e) => e.dish_id)
    );
    const available = live.knownDishes.filter(
      (d) =>
        !existingIds.has(d.id) &&
        !["dessert", "fruit", "bakery"].includes(d.category)
    );
    const qSlug = slugifyDishName(customName);
    if (!qSlug) return available.slice(0, 10);
    return available
      .filter((d) => slugifyDishName(d.name).includes(qSlug))
      .slice(0, 10);
  }, [live.knownDishes, live.entries, activeTab, customName]);

  function togglePendingPult(dishId: string) {
    setPendingPultIds((prev) =>
      prev.includes(dishId)
        ? prev.filter((id) => id !== dishId)
        : [...prev, dishId]
    );
  }

  async function confirmPendingPult() {
    if (pendingPultIds.length === 0 || busyId) return;
    setBusyId("pult-batch");
    try {
      const hasSession = await ensureAuthSession();
      if (!hasSession) {
        toast("Nije moguće pokrenuti sesiju. Pokušaj ponovno.", "error");
        return;
      }
      const gps = await getGpsPosition();
      let okCount = 0;
      let lastMsg = "";

      for (const dishId of pendingPultIds) {
        const turnstileToken = await getTurnstileToken();
        const res = await fetch("/api/menu/vote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dish_id: dishId,
            meal_period: "all_day",
            vote: "available",
            ...gps,
            turnstileToken,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast(data.error ?? "Prijava nije uspjela.", "error");
          break;
        }
        okCount += 1;
        lastMsg = data.message ?? "";
      }

      if (okCount > 0) {
        toast(
          okCount === 1
            ? lastMsg || "Stavka prijavljena na pultu."
            : `Prijavljeno ${okCount} stavki. Nakon 3 potvrde postaju aktivne uživo.`,
          "success"
        );
        setPendingPultIds([]);
        setPultSheetOpen(false);
        await refreshLive();
      }
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Potrebna je GPS lokacija.",
        "error"
      );
    } finally {
      setBusyId(null);
    }
  }

  async function submitCustomPultItem(e: React.FormEvent) {
    e.preventDefault();
    if (customPultName.trim().length < 2 || busyId) return;
    setBusyId("pult-custom");
    try {
      const hasSession = await ensureAuthSession();
      if (!hasSession) {
        toast("Nije moguće pokrenuti sesiju. Pokušaj ponovno.", "error");
        return;
      }
      const [gps, turnstileToken] = await Promise.all([
        getGpsPosition(),
        getTurnstileToken(),
      ]);
      const res = await fetch("/api/menu/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          custom_dish_name: customPultName.trim(),
          custom_category: pultSheetCat,
          meal_period: "all_day",
          vote: "available",
          ...gps,
          turnstileToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error ?? "Dodavanje nije uspjelo.", "error");
        return;
      }
      toast(data.message ?? "Stavka dodana na pult.", "success");
      setCustomPultName("");
      setPultSheetOpen(false);
      await refreshLive();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Potrebna je GPS lokacija.",
        "error"
      );
    } finally {
      setBusyId(null);
    }
  }

  async function submitLineDish(e: React.FormEvent) {
    e.preventDefault();
    if ((!selectedKnownDishId && customName.trim().length < 2) || busyId) return;
    setBusyId("line-dish");
    try {
      const hasSession = await ensureAuthSession();
      if (!hasSession) {
        toast("Nije moguće pokrenuti sesiju. Pokušaj ponovno.", "error");
        return;
      }
      const [gps, turnstileToken] = await Promise.all([
        getGpsPosition(),
        getTurnstileToken(),
      ]);
      // Bind directly to active meal period (lunch / dinner / breakfast) when allowed
      const targetPeriod: MealPeriod =
        activeTab !== "orders" && canConfirmTab ? activeTab : "all_day";

      const payload = selectedKnownDishId
        ? {
            dish_id: selectedKnownDishId,
            meal_period: targetPeriod,
            vote: "available",
            ...gps,
            turnstileToken,
          }
        : {
            custom_dish_name: customName.trim(),
            custom_category: customCategory,
            meal_period: targetPeriod,
            vote: "available",
            ...gps,
            turnstileToken,
          };

      const res = await fetch("/api/menu/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error ?? "Dodavanje nije uspjelo.", "error");
        return;
      }
      toast(
        data.message ??
          "Jelo dodano na liniju. Kad potvrde još 2 studenta, postaje potvrđeno uživo.",
        "success"
      );
      setCustomName("");
      setSelectedKnownDishId(null);
      setLineSheetOpen(false);
      await refreshLive();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Potrebna je GPS lokacija.",
        "error"
      );
    } finally {
      setBusyId(null);
    }
  }

  async function reportOrderItem(
    dishId: string,
    vote: "available" | "low" | "sold_out"
  ) {
    if (busyId) return;
    setBusyId(dishId);
    try {
      const hasSession = await ensureAuthSession();
      if (!hasSession) {
        toast("Nije moguće pokrenuti sesiju. Pokušaj ponovno.", "error");
        return;
      }
      const [gps, turnstileToken] = await Promise.all([
        getGpsPosition(),
        getTurnstileToken(),
      ]);
      const res = await fetch("/api/menu/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dish_id: dishId,
          meal_period: "orders",
          vote,
          ...gps,
          turnstileToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error ?? "Prijava nije uspjela.", "error");
        return;
      }
      toast(data.message ?? "Stanje narudžbe ažurirano.", "success");
      setOrderSheetOpen(false);
      setSelectedOrderDishId("");
      await refreshLive();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Potrebna je GPS lokacija.",
        "error"
      );
    } finally {
      setBusyId(null);
    }
  }

  const displayedDate = formatCroatianDate(
    live.selectedDate ?? live.schedule?.zagrebDate
  );
  const selectedDayInfo =
    live.weekDays.find(
      (d) => d.date === (live.selectedDate ?? live.schedule?.zagrebDate)
    ) ?? null;
  const selectedOverride = selectedDayInfo?.override ?? null;
  const holidayNotice =
    selectedOverride?.note ??
    (live.schedule?.isHolidayOverride ? live.schedule.note : null);

  return (
    <main className="flex flex-1 flex-col gap-5 px-4 pt-4 md:px-6 md:pt-7">
      {/* Header */}
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--fg)]">
            Jelovnik
          </h1>
          <p className="mt-0.5 text-sm text-[var(--fg-muted)]">
            {displayedDate}{" "}
            <span className="inline-block whitespace-nowrap font-mono-num text-xs text-[var(--fg-subtle)]">
              · {activeTabMeta.hours}
            </span>
          </p>
        </div>
        {live.menuChanges.length > 0 && (
          <span className="font-mono-num text-[11px] text-[var(--q-med)]">
            SCVZ izmjena u tjednu
          </span>
        )}
      </header>

      {/* Mon–Sun Day Strip */}
      {live.weekDays.length > 0 && (
        <div className="grid grid-cols-7 gap-1">
          {live.weekDays.map((d) => {
            const selected = d.date === live.selectedDate;
            return (
              <button
                key={d.date}
                type="button"
                onClick={() => {
                  setPendingPultIds([]);
                  selectMenuDate(d.date);
                }}
                className={`pressable flex min-h-[48px] flex-col items-center justify-center rounded-xl border py-2 text-center ${
                  selected
                    ? "accent-pill"
                    : d.isToday
                      ? "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--fg)]"
                      : "border-transparent text-[var(--fg-muted)] hover:bg-[var(--surface)]"
                }`}
              >
                <span className="text-[10px]">{d.shortLabel}</span>
                <span className="font-mono-num text-[13px]">{d.dayNum}</span>
                <span className="mt-0.5 flex h-1.5 items-center gap-0.5">
                  {d.override?.isClosed ? (
                    <span
                      className="h-1 w-1 rounded-full"
                      style={{ backgroundColor: "var(--q-red)" }}
                    />
                  ) : (
                    <>
                      {d.hasOfficialMenu && (
                        <span
                          className="h-1 w-1 rounded-full"
                          style={{ backgroundColor: "var(--brand)" }}
                        />
                      )}
                      {d.changeCount > 0 && (
                        <span
                          className="h-1 w-1 rounded-full"
                          style={{ backgroundColor: "var(--q-med)" }}
                        />
                      )}
                    </>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* SCVZ Holiday / Special working-hours notice */}
      {holidayNotice && (
        <section className="rounded-xl border border-[var(--q-med)]/35 bg-[var(--surface)] px-4 py-3 text-xs">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-display font-bold text-[var(--q-med)]">
              SCVZ obavijest o radnom vremenu
            </p>
            {selectedOverride && (
              <span className="font-mono-num text-[11px] text-[var(--fg-muted)]">
                {selectedOverride.isClosed
                  ? "Zatvoreno ovaj dan"
                  : `${selectedOverride.openTime}–${selectedOverride.closeTime}`}
              </span>
            )}
          </div>
          <p className="mt-1 leading-relaxed text-[var(--fg-muted)]">
            {holidayNotice}
          </p>
        </section>
      )}

      {/* Underlined Editorial Meal Tabs */}
      <div className="flex items-center gap-5 border-b border-[var(--border)] overflow-x-auto">
        {TABS.map((t) => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`shrink-0 border-b-2 pb-2.5 pt-1 font-display text-sm font-bold transition ${
                active
                  ? "border-[var(--brand)] text-[var(--fg)]"
                  : "border-transparent text-[var(--fg-muted)] hover:text-[var(--fg)]"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Active Orders status bar OR closed/past/future notice */}
      {activeTab === "orders" &&
      tabPermission?.allowed &&
      live.schedule?.orders.current ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)] px-3.5 py-2.5 text-xs text-[var(--brand-fg)]">
          <span className="inline-flex min-w-0 items-center gap-2 font-medium">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: "var(--brand-fg)" }}
            />
            <span className="truncate">Narudžbe otvorene</span>
          </span>
          <span className="shrink-0 whitespace-nowrap font-mono-num text-[11px]">
            <OrdersCountdown
              zagrebDate={live.schedule.zagrebDate}
              endTime={live.schedule.orders.current.end}
              onExpire={() => void refreshLive({ includeMe: false, force: true })}
            />{" "}
            · do {live.schedule.orders.current.end}
          </span>
        </div>
      ) : tabPermission && !tabPermission.allowed ? (
        <div className="flex items-center gap-2 text-xs text-[var(--fg-muted)]">
          <IconLock className="h-3.5 w-3.5 shrink-0 text-[var(--fg-subtle)]" />
          <span>{tabPermission.reason}</span>
        </div>
      ) : null}

      {/* Search bar */}
      <div className="relative">
        <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--fg-subtle)]" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Pretraži jela..."
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2.5 pl-10 pr-3.5 text-sm text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:border-[var(--brand-border)] focus:outline-none"
        />
      </div>

      {/* SCVZ Mid-week changes notice */}
      {tabChanges.length > 0 && (
        <div className="rounded-xl border border-[var(--q-med)]/35 bg-[var(--surface)] px-4 py-3 text-xs">
          <p className="font-display font-bold text-[var(--q-med)]">
            Promjena na službenom jelovniku
          </p>
          <ul className="mt-1.5 space-y-1 text-[var(--fg-muted)]">
            {tabChanges.map((c) => (
              <li key={c.id} className="flex items-baseline gap-2">
                <span className="font-mono-num text-[11px]">
                  {c.change_type === "added" ? "+" : "−"}
                </span>
                <span className={c.change_type === "removed" ? "line-through" : ""}>
                  {c.dish_name}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Two-column on desktop: Left = Meal & Off-menu line dishes; Right = Pult */}
      <div className="grid grid-cols-1 gap-7 md:grid-cols-[1.15fr_0.85fr] md:items-start md:gap-8">
        {/* LEFT: Official Meal + Dodatno na liniji */}
        <div className="space-y-6">
          <section>
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[var(--fg)]">
                {activeTab === "orders"
                  ? "Jela po narudžbi"
                  : `Službeni jelovnik · ${activeTabMeta.label}`}
              </h2>
              {activeTab === "orders" && canConfirmTab && (
                <button
                  type="button"
                  onClick={() => setOrderSheetOpen(true)}
                  className="font-mono-num text-[11px] text-[var(--brand-fg)] hover:underline"
                >
                  + Prijavi narudžbu
                </button>
              )}
            </div>

            {/* Historical menu repeat or suspected SCVZ copy-paste warning */}
            {tabSimilarity && (
              <button
                type="button"
                onClick={() => setSimilaritySheetOpen(true)}
                className={`mb-3 flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                  tabSimilarity.isSuspectedCopyPaste
                    ? "border-[var(--q-med)]/45 bg-[var(--surface)] hover:border-[var(--q-med)]"
                    : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="min-w-0">
                  {tabSimilarity.isSuspectedCopyPaste ? (
                    <>
                      <p className="font-display font-bold text-[var(--q-med)]">
                        Moguća greška u SCVZ objavi ({tabSimilarity.similarityPct}% isti kao jučer)
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--fg-muted)]">
                        Gotovo identičan jelovniku od {formatCroatianDate(tabSimilarity.matchedDate).toLowerCase()} (moguć copy-paste).
                      </p>
                    </>
                  ) : (
                    <p className="text-[var(--fg-muted)]">
                      Sličan meni bio prije{" "}
                      <strong className="font-medium text-[var(--fg)]">
                        {formatDaysAgoHr(tabSimilarity.daysAgo)}
                      </strong>{" "}
                      <span className="font-mono-num text-[11px] text-[var(--brand-fg)]">
                        · {tabSimilarity.similarityPct}% sličnosti
                      </span>
                    </p>
                  )}
                </div>
                <span className="shrink-0 font-mono-num text-[11px] text-[var(--fg-subtle)]">
                  {tabSimilarity.diff.length > 0 ? "Razlike ›" : "Detalji ›"}
                </span>
              </button>
            )}

            {officialTabEntries.length > 0 ? (
              <GroupedMenuList
                entries={officialTabEntries}
                userRatings={live.userRatings}
                userVotes={live.userVotes}
                permission={tabPermission}
                allowRating={isViewingToday}
              />
            ) : (
              <p className="border-t border-[var(--border)] pt-3 text-sm leading-relaxed text-[var(--fg-muted)]">
                {selectedOverride?.isClosed
                  ? "Menza ne radi na ovaj dan prema SCVZ obavijesti."
                  : activeTab === "orders"
                    ? "Još nitko nije prijavio status pojedinog jela po narudžbi za danas."
                    : selectedOverride
                      ? `SCVZ nije objavio dnevni jelovnik za ovaj dan (radno vrijeme ${selectedOverride.openTime}–${selectedOverride.closeTime}). Kad krene termin, studenti u menzi mogu dodati jela koja su na liniji.`
                      : "Službeni SCVZ meni za ovaj termin još nije objavljen. Kad krene termin, studenti u menzi mogu dodati što se stvarno poslužuje."}
              </p>
            )}

            {/* Permanent order catalog preview on the Orders tab (split Morning vs Hot) */}
            {activeTab === "orders" && live.orderCatalog.length > 0 && (
              <div className="mt-5 space-y-4 border-t border-[var(--border)] pt-4">
                {(
                  [
                    {
                      cat: "order_morning",
                      title: "Jutarnje · 08–10:45",
                    },
                    {
                      cat: "order_hot",
                      title: "Topla jela · 15–17:30 · 20–21",
                    },
                  ] as const
                ).map((group) => {
                  const items = live.orderCatalog.filter(
                    (d) =>
                      d.category === group.cat &&
                      (search.trim()
                        ? d.name.toLowerCase().includes(search.trim().toLowerCase())
                        : true)
                  );
                  if (items.length === 0) return null;
                  return (
                    <div key={group.cat} className="space-y-2">
                      <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                        {group.title}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {items.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            disabled={!canConfirmTab}
                            onClick={() => {
                              setSelectedOrderDishId(d.id);
                              setOrderSheetOpen(true);
                            }}
                            className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--fg)] transition hover:border-[var(--brand-border)] disabled:cursor-default disabled:opacity-75"
                          >
                            {d.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Off-menu / other-day line dishes (NOT pult!) */}
          {activeTab !== "orders" && (
            <section className="hairline-section">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 className="font-display text-base font-bold text-[var(--fg)]">
                  Dodatno na liniji
                </h2>
                {canConfirmTab && (
                  <button
                    type="button"
                    onClick={() => setLineSheetOpen(true)}
                    className="inline-flex items-center gap-1 font-mono-num text-[11px] text-[var(--brand-fg)] hover:underline"
                  >
                    <IconPlus className="h-3 w-3" />
                    Dodaj jelo s linije
                  </button>
                )}
              </div>

              {extraLineEntries.length > 0 ? (
                <div className="divide-y divide-[var(--border)]">
                  {extraLineEntries.map((entry) => (
                    <DishRow
                      key={entry.id}
                      entry={entry}
                      userRating={live.userRatings[entry.id]}
                      userVote={live.userVotes[entry.id]}
                      permission={tabPermission}
                      allowRating={isViewingToday}
                    />
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[var(--fg-muted)]">
                  {canConfirmTab
                    ? "Ima na liniji jelo od jučer ili izvan menija? Dodaj ga iz baze poznatih SCVZ jela pa ostali mogu potvrditi."
                    : "Nema prijavljenih dodatnih jela izvan službenog menija."}
                </p>
              )}
            </section>
          )}
        </div>

        {/* RIGHT: Pult (Kolači, Voće, Peciva) — single clean section, NO 3 empty boxes! */}
        <section
          id="pult"
          className="hairline-section md:border-t-0 md:pt-0"
        >
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[var(--fg)]">
              Pult · kolači, voće i peciva
            </h2>
            {canConfirmPult && (
              <button
                type="button"
                onClick={() => setPultSheetOpen(true)}
                className="inline-flex items-center gap-1 font-mono-num text-[11px] text-[var(--brand-fg)] hover:underline"
              >
                <IconPlus className="h-3 w-3" />
                Prijavi s pulta
              </button>
            )}
          </div>

          {pultEntries.length > 0 ? (
            <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
              {pultEntries.map((entry) => (
                <DishRow
                  key={entry.id}
                  entry={entry}
                  userRating={live.userRatings[entry.id]}
                  userVote={live.userVotes[entry.id]}
                  permission={pultPermission}
                  allowRating={isViewingToday}
                />
              ))}
            </div>
          ) : (
            <p className="border-t border-[var(--border)] pt-3 text-sm text-[var(--fg-muted)]">
              {canConfirmPult
                ? "Još nitko nije prijavio što je danas na pultu kod blagajne."
                : "Nema prijava za pult na odabrani dan."}
            </p>
          )}
        </section>
      </div>

      {/* SHEET 1: Add off-menu / other-day line dish */}
      <BottomSheet
        open={lineSheetOpen}
        onClose={() => setLineSheetOpen(false)}
        title={`Dodaj jelo · ${activeTabMeta.label}`}
        subtitle="Odaberi poznato SCVZ jelo od drugih dana ili upiši novo. Nakon 3 potvrde postaje aktivno uživo."
      >
        {!canAddNewItems ? (
          <div className="space-y-3 text-sm text-[var(--fg-muted)]">
            <p>
              Kao gost možeš potvrditi postojeće prijedloge, a za dodavanje novih jela s linije poveži profil (Google, Discord ili email).
            </p>
            <Link
              href="/profil"
              className="accent-btn inline-flex w-full justify-center rounded-xl py-2.5 text-sm font-bold"
            >
              Poveži profil
            </Link>
          </div>
        ) : (
          <form onSubmit={submitLineDish} className="space-y-4">
            <div>
              <input
                type="text"
                value={customName}
                onChange={(e) => {
                  setCustomName(e.target.value);
                  setSelectedKnownDishId(null);
                }}
                maxLength={64}
                placeholder="Traži poznato jelo (npr. pohani sir, bolonjez, pire...)"
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:border-[var(--brand)] focus:outline-none"
              />
            </div>

            {matchingKnownDishes.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                  Poznata jela iz prijašnjih menija
                </p>
                <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
                  {matchingKnownDishes.map((d) => {
                    const picked = selectedKnownDishId === d.id;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          setSelectedKnownDishId(picked ? null : d.id);
                          setCustomName(picked ? "" : d.name);
                        }}
                        className={`rounded-full border px-3 py-1.5 text-xs transition ${
                          picked
                            ? "accent-pill"
                            : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg)] hover:border-[var(--brand-border)]"
                        }`}
                      >
                        {d.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {!selectedKnownDishId && customName.trim().length >= 2 && (
              <div className="space-y-1.5">
                <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                  Vrsta novog jela
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { key: "main", label: "Glavno jelo" },
                      { key: "side", label: "Prilog" },
                      { key: "extra", label: "Ostalo" },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setCustomCategory(cat.key)}
                      className={`rounded-xl border py-2 text-xs font-medium transition ${
                        customCategory === cat.key
                          ? "accent-pill"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)]"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={
                busyId === "line-dish" ||
                (!selectedKnownDishId && customName.trim().length < 2)
              }
              className="accent-btn w-full rounded-xl py-2.5 text-sm font-bold transition disabled:opacity-50"
            >
              {busyId === "line-dish" ? "Spremam..." : "Dodaj na aktualnu liniju"}
            </button>
          </form>
        )}
      </BottomSheet>

      {/* SHEET 2: Report Pult items (2-step multi-select prevents misclicks) */}
      <BottomSheet
        open={pultSheetOpen}
        onClose={() => setPultSheetOpen(false)}
        title="Prijavi što je na pultu"
        subtitle="Označi jednu ili više stavki pa potvrdi jednim klikom."
      >
        {!canAddNewItems ? (
          <div className="space-y-3 text-sm text-[var(--fg-muted)]">
            <p>
              Za prijavu novih stavki na pultu poveži profil. Već prijavljene stavke možeš potvrditi direktno klikom na njih.
            </p>
            <Link
              href="/profil"
              className="accent-btn inline-flex w-full justify-center rounded-xl py-2.5 text-sm font-bold"
            >
              Poveži profil
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex gap-4 border-b border-[var(--border)]">
              {(
                [
                  { key: "dessert", label: "Kolači" },
                  { key: "fruit", label: "Voće" },
                  { key: "bakery", label: "Peciva" },
                ] as const
              ).map((g) => (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => setPultSheetCat(g.key)}
                  className={`border-b-2 pb-2 font-display text-sm font-bold transition ${
                    pultSheetCat === g.key
                      ? "border-[var(--brand)] text-[var(--fg)]"
                      : "border-transparent text-[var(--fg-muted)]"
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              {live.pultCatalog
                .filter((d) => d.category === pultSheetCat)
                .map((dish) => {
                  const alreadyReported = pultEntriesByDishId.has(dish.id);
                  const selected = pendingPultIds.includes(dish.id);
                  return (
                    <button
                      key={dish.id}
                      type="button"
                      disabled={alreadyReported}
                      onClick={() => togglePendingPult(dish.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition disabled:opacity-40 ${
                        selected
                          ? "accent-pill"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg)] hover:border-[var(--brand-border)]"
                      }`}
                    >
                      {selected && <IconCheck className="h-3 w-3" />}
                      <span>{dish.name}</span>
                    </button>
                  );
                })}
            </div>

            {pendingPultIds.length > 0 && (
              <button
                type="button"
                disabled={busyId === "pult-batch"}
                onClick={confirmPendingPult}
                className="accent-btn w-full rounded-xl py-2.5 text-sm font-bold transition disabled:opacity-50"
              >
                {busyId === "pult-batch"
                  ? "Šaljem..."
                  : `Potvrdi odabrano (${pendingPultIds.length})`}
              </button>
            )}

            <form
              onSubmit={submitCustomPultItem}
              className="flex gap-2 border-t border-[var(--border)] pt-3"
            >
              <input
                type="text"
                value={customPultName}
                onChange={(e) => setCustomPultName(e.target.value)}
                maxLength={48}
                placeholder="Nešto drugo na pultu?"
                className="flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:border-[var(--brand)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={
                  busyId === "pult-custom" || customPultName.trim().length < 2
                }
                className="accent-pill shrink-0 rounded-xl px-3 py-2 text-xs font-bold disabled:opacity-50"
              >
                Dodaj
              </button>
            </form>
          </div>
        )}
      </BottomSheet>

      {/* SHEET 3: Order item picker */}
      <BottomSheet
        open={orderSheetOpen}
        onClose={() => setOrderSheetOpen(false)}
        title="Prijavi jelo po narudžbi"
        subtitle="Odaberi jelo i njegovo trenutno stanje."
      >
        {!canAddNewItems ? (
          <div className="space-y-3 text-sm text-[var(--fg-muted)]">
            <p>
              Za prijavu novih jela po narudžbi poveži profil (Google, Discord ili email). Već prikazana jela možeš potvrditi direktno klikom na njih.
            </p>
            <Link
              href="/profil"
              className="accent-btn inline-flex w-full justify-center rounded-xl py-2.5 text-sm font-bold"
            >
              Poveži profil
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
              {live.orderCatalog.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedOrderDishId(d.id)}
                  className={`rounded-full border px-3 py-1.5 text-xs transition ${
                    selectedOrderDishId === d.id
                      ? "accent-pill"
                      : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg)]"
                  }`}
                >
                  {d.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: "available", label: "Ima" },
                  { key: "low", label: "Pri kraju" },
                  { key: "sold_out", label: "Nestalo" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSelectedOrderVote(opt.key)}
                  className={`rounded-xl border py-2 text-xs font-medium ${
                    selectedOrderVote === opt.key
                      ? "accent-pill"
                      : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={!selectedOrderDishId || Boolean(busyId)}
              onClick={() => reportOrderItem(selectedOrderDishId, selectedOrderVote)}
              className="accent-btn w-full rounded-xl py-2.5 text-sm font-bold disabled:opacity-50"
            >
              Spremi prijavu
            </button>
          </div>
        )}
      </BottomSheet>
      {/* Bottom Sheet: Historical menu similarity & diff */}
      <BottomSheet
        open={similaritySheetOpen && Boolean(tabSimilarity)}
        onClose={() => setSimilaritySheetOpen(false)}
        title={
          tabSimilarity?.isSuspectedCopyPaste
            ? "Moguća greška u SCVZ objavi"
            : "Usporedba s ranijim menijem"
        }
        subtitle={
          tabSimilarity
            ? `${formatCroatianDate(tabSimilarity.matchedDate)} (prije ${formatDaysAgoHr(tabSimilarity.daysAgo)}) · ${tabSimilarity.similarityPct}% sličnosti`
            : undefined
        }
      >
        {tabSimilarity && (
          <div className="space-y-4 text-sm">
            {tabSimilarity.isSuspectedCopyPaste && (
              <p className="rounded-xl border border-[var(--q-med)]/35 bg-[var(--bg)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--fg-muted)]">
                Jelovnik za ovaj termin gotovo se u potpunosti poklapa s jučerašnjim. Moguće je da je SCVZ greškom kopirao jelovnik od prethodnog dana ili da novi još nije ispravno objavljen.
              </p>
            )}

            <div className="flex items-center justify-between border-y border-[var(--border)] py-2.5 font-mono-num text-xs text-[var(--fg-muted)]">
              <span>Istih stavki: {tabSimilarity.identicalCount}</span>
              <span>
                Razlika:{" "}
                {tabSimilarity.diff.length === 0
                  ? "nema (100% isti)"
                  : tabSimilarity.diff.length}
              </span>
            </div>

            {tabSimilarity.diff.length === 0 ? (
              <p className="text-xs leading-relaxed text-[var(--fg-muted)]">
                Sve stavke jelovnika su potpuno identične onima od{" "}
                {formatCroatianDate(tabSimilarity.matchedDate).toLowerCase()}.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {tabSimilarity.diff.map((item, idx) => (
                  <li key={idx} className="py-2.5 text-xs leading-relaxed">
                    {item.group && (
                      <span className="mb-0.5 block font-mono-num text-[10px] text-[var(--fg-subtle)]">
                        {item.group}
                      </span>
                    )}
                    {item.kind === "swap" ? (
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-[var(--fg-subtle)] line-through">
                          {item.oldName}
                        </span>
                        <span className="font-mono-num text-[var(--fg-subtle)]">
                          →
                        </span>
                        <span className="font-medium text-[var(--fg)]">
                          {item.newName}
                        </span>
                      </div>
                    ) : item.kind === "removed" ? (
                      <div className="flex items-baseline gap-2 text-[var(--fg-subtle)]">
                        <span className="font-mono-num">−</span>
                        <span className="line-through">{item.name}</span>
                      </div>
                    ) : (
                      <div className="flex items-baseline gap-2 text-[var(--brand-fg)]">
                        <span className="font-mono-num">+</span>
                        <span className="font-medium">{item.name}</span>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </BottomSheet>
    </main>
  );
}
