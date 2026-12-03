"use client";

import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  GitCompareArrows,
  Lock,
  Plus,
  Search,
  Sparkles,
  UserPlus,
  Utensils,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { DishRow } from "@/components/DishRow";
import { slugifyDishName } from "@/lib/algorithms";
import { CATEGORY_LABELS, type MealPeriod } from "@/lib/constants";

type MenuTab = Exclude<MealPeriod, "all_day">;

const TABS: { key: MenuTab; label: string; hours: string }[] = [
  { key: "breakfast", label: "Doručak", hours: "08:00–11:00 • narudžbe do 10:30" },
  { key: "lunch", label: "Ručak", hours: "11:00–18:00 • narudžbe 15:00–17:30" },
  { key: "dinner", label: "Večera", hours: "18:00–22:00 • narudžbe 20:00–21:00" },
  { key: "orders", label: "Narudžbe", hours: "08–10:30 • 15–17:30 • 20–21" },
];

const MEAL_LABELS: Record<string, string> = {
  breakfast: "Doručak",
  lunch: "Ručak",
  dinner: "Večera",
  orders: "Narudžbe",
  all_day: "Pult",
};

export default function MeniPage() {
  const {
    live,
    selectMenuDate,
    getGpsPosition,
    getTurnstileToken,
    refreshLive,
    toast,
  } = useApp();
  const [activeTab, setActiveTab] = useState<MenuTab>("lunch");
  const [tabInitialized, setTabInitialized] = useState(false);
  const [search, setSearch] = useState("");
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [selectedKnownDishId, setSelectedKnownDishId] = useState<string | null>(
    null
  );
  const [customCategory, setCustomCategory] = useState<
    "dessert" | "fruit" | "bakery" | "main" | "side" | "extra"
  >("extra");
  const [orderPickerOpen, setOrderPickerOpen] = useState(false);
  const [selectedOrderDishId, setSelectedOrderDishId] = useState("");
  const [selectedOrderVote, setSelectedOrderVote] = useState<
    "available" | "low" | "sold_out"
  >("available");

  // Two-step multi-select for Pult (Kolači, Voće, Peciva) — prevents accidental 1-tap submits!
  const [pendingPultIds, setPendingPultIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!tabInitialized && live.schedule?.defaultMealTab) {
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

  const tabEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return live.entries.filter((e) => {
      if (e.dish && ["dessert", "fruit", "bakery"].includes(e.dish.category)) {
        return false;
      }
      if (e.meal_period === "all_day") return false;
      const matchesTab =
        activeTab === "orders"
          ? e.meal_period === "orders"
          : e.meal_period === activeTab;
      if (!matchesTab) return false;
      if (!q) return true;
      return (e.dish?.name ?? "").toLowerCase().includes(q);
    });
  }, [live.entries, activeTab, search]);

  const extraOffMenuEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return live.entries.filter((e) => {
      if (e.dish && ["dessert", "fruit", "bakery"].includes(e.dish.category)) {
        return false;
      }
      if (e.meal_period !== "all_day") return false;
      if (!q) return true;
      return (e.dish?.name ?? "").toLowerCase().includes(q);
    });
  }, [live.entries, search]);

  const pultEntriesByDishId = useMemo(() => {
    const map = new Map<string, (typeof live.entries)[number]>();
    for (const e of live.entries) {
      if (e.dish && ["dessert", "fruit", "bakery"].includes(e.dish.category)) {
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

  // Known SCVZ & curated dishes autocomplete (diacritic-insensitive)
  const matchingKnownDishes = useMemo(() => {
    const todayDishIds = new Set(live.entries.map((e) => e.dish_id));
    const available = live.knownDishes.filter((d) => !todayDishIds.has(d.id));
    const qSlug = slugifyDishName(customName);
    if (!qSlug) return available.slice(0, 8);
    return available
      .filter((d) => slugifyDishName(d.name).includes(qSlug))
      .slice(0, 8);
  }, [live.knownDishes, live.entries, customName]);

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
            ? lastMsg || "Stavka prijavljena! (Možeš je povući klikom na redak.)"
            : `Prijavljeno ${okCount} stavki! Kad potvrde još 2 studenta, postaju potvrđene uživo (+15 bodova).`,
          "success"
        );
        setPendingPultIds([]);
        await refreshLive();
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Potrebna je GPS lokacija.", "error");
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
      toast(data.message ?? "Potvrđeno!", "success");
      setOrderPickerOpen(false);
      setSelectedOrderDishId("");
      await refreshLive();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Potrebna je GPS lokacija.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function submitCustomDish(e: React.FormEvent) {
    e.preventDefault();
    if ((!selectedKnownDishId && customName.trim().length < 2) || busyId) return;
    setBusyId("custom");
    try {
      const [gps, turnstileToken] = await Promise.all([
        getGpsPosition(),
        getTurnstileToken(),
      ]);
      const targetPeriod: MealPeriod =
        selectedKnownDishId ||
        customCategory === "extra" ||
        customCategory === "dessert" ||
        customCategory === "fruit" ||
        customCategory === "bakery" ||
        activeTab === "orders"
          ? "all_day"
          : canConfirmTab
            ? activeTab
            : "all_day";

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
          "Prijavljeno! Kad potvrde još 2 studenta, postaje potvrđeno uživo (+15 bodova).",
        "success"
      );
      setCustomName("");
      setSelectedKnownDishId(null);
      setCustomOpen(false);
      await refreshLive();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Potrebna je GPS lokacija.", "error");
    } finally {
      setBusyId(null);
    }
  }

  const pultGroups: Array<{
    category: "dessert" | "fruit" | "bakery";
    title: string;
  }> = [
    { category: "dessert", title: "Kolači" },
    { category: "fruit", title: "Voće" },
    { category: "bakery", title: "Peciva & Ekstra" },
  ];

  const activeTabMeta = TABS.find((t) => t.key === activeTab)!;

  return (
    <main className="flex flex-1 flex-col gap-4 px-4 pt-4">
      <header className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-white">
            Jelovnik
          </h1>
          <p className="font-mono-num text-xs text-zinc-500">
            {live.selectedDate ?? live.schedule?.zagrebDate ?? "Danas"} •{" "}
            {activeTabMeta.hours}
          </p>
        </div>

        {canConfirmPult && canAddNewItems && (
          <button
            type="button"
            onClick={() => setCustomOpen((v) => !v)}
            className="accent-pill inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Dodaj ekstra
          </button>
        )}
      </header>

      {/* Mon–Sun Weekly Day Selector */}
      {live.weekDays.length > 0 && (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-zinc-500">
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="h-3.5 w-3.5" />
              Tjedan (Pon – Ned)
            </span>
            {live.menuChanges.length > 0 && (
              <span className="inline-flex items-center gap-1 text-amber-300">
                <GitCompareArrows className="h-3 w-3" />
                SCVZ izmjena detektirana
              </span>
            )}
          </div>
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
                  className={`relative flex flex-col items-center rounded-xl border py-1.5 text-center transition ${
                    selected
                      ? "accent-pill"
                      : d.isToday
                        ? "border-white/20 bg-white/[0.05] text-zinc-100"
                        : "border-white/[0.06] bg-[#111114] text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <span className="text-[10px] font-medium">{d.shortLabel}</span>
                  <span className="font-mono-num text-xs font-semibold">
                    {d.dayNum}
                  </span>
                  <div className="mt-0.5 flex items-center gap-0.5">
                    {d.hasOfficialMenu && (
                      <span className="h-1 w-1 rounded-full bg-emerald-400" />
                    )}
                    {d.changeCount > 0 && (
                      <span
                        className="h-1 w-1 rounded-full bg-amber-400"
                        title="Detektirana izmjena jelovnika"
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Guest notice: unregistered users can confirm/reject existing items, registered can also add new ones */}
      {canConfirmPult && !canAddNewItems && (
        <div className="surface-card flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
          <div className="flex items-start gap-2 text-zinc-400">
            <UserPlus className="mt-0.5 h-4 w-4 shrink-0 accent-text" />
            <span>
              Kao gost možeš <strong className="text-zinc-200">potvrditi ili opovrgnuti</strong> prikazana jela. Za dodavanje novih jela i pulta poveži profil.
            </span>
          </div>
          <Link
            href="/profil"
            className="accent-pill shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
          >
            Poveži
          </Link>
        </div>
      )}

      {/* Add off-menu / extra food drawer with known SCVZ catalog autocomplete */}
      {customOpen && canConfirmPult && canAddNewItems && (
        <form onSubmit={submitCustomDish} className="surface-card space-y-3 p-4">
          <div>
            <p className="text-xs font-semibold text-white">
              Dodaj hranu izvan službenog menija
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              Odaberi iz popisa poznatih SCVZ jela ili upiši novo. Kad potvrde ukupno 3 studenta, postaje potvrđeno uživo (+15 bodova).
            </p>
          </div>

          <input
            type="text"
            value={customName}
            onChange={(e) => {
              setCustomName(e.target.value);
              setSelectedKnownDishId(null);
            }}
            placeholder="Pretraži poznata jela ili upiši naziv..."
            maxLength={64}
            className="w-full rounded-lg border border-white/10 bg-[#09090B] px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:outline-none"
          />

          {/* Known catalog quick picks (grows automatically with every SCVZ scrape) */}
          {matchingKnownDishes.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] text-zinc-500">
                {customName.trim()
                  ? "Podudaranja iz poznatog kataloga menze:"
                  : "Poznata jela iz menze (1 klik za odabir):"}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {matchingKnownDishes.map((dish) => {
                  const picked = selectedKnownDishId === dish.id;
                  return (
                    <button
                      key={dish.id}
                      type="button"
                      onClick={() => {
                        if (picked) {
                          setSelectedKnownDishId(null);
                        } else {
                          setSelectedKnownDishId(dish.id);
                          setCustomName(dish.name);
                        }
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition ${
                        picked
                          ? "accent-pill font-medium"
                          : "border-white/10 bg-[#141418] text-zinc-300 hover:border-white/25 hover:text-white"
                      }`}
                    >
                      {picked && <Check className="h-3 w-3" />}
                      {dish.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {!selectedKnownDishId && customName.trim().length >= 2 && (
            <div className="space-y-1.5">
              <p className="text-[11px] text-zinc-500">Kategorija novog jela:</p>
              <div className="flex flex-wrap gap-1.5">
                {(["extra", "main", "side", "dessert", "fruit", "bakery"] as const).map(
                  (cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCustomCategory(cat)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                        customCategory === cat
                          ? "accent-pill"
                          : "border-white/10 bg-[#151519] text-zinc-400"
                      }`}
                    >
                      {CATEGORY_LABELS[cat]}
                    </button>
                  )
                )}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setCustomOpen(false);
                setSelectedKnownDishId(null);
                setCustomName("");
              }}
              className="rounded-lg px-3 py-1.5 text-xs text-zinc-400 hover:text-white"
            >
              Odustani
            </button>
            <button
              type="submit"
              disabled={
                busyId === "custom" ||
                (!selectedKnownDishId && customName.trim().length < 2)
              }
              className="accent-btn rounded-lg px-3.5 py-1.5 text-xs font-semibold transition disabled:opacity-50"
            >
              {selectedKnownDishId ? "Prijavi odabrano (GPS)" : "Prijavi novo (GPS)"}
            </button>
          </div>
        </form>
      )}

      {/* Meal period segmented tabs */}
      <div className="grid grid-cols-4 gap-1 rounded-xl border border-white/[0.08] bg-[#111114] p-1">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          const isWindowLive = live.mealPermissions[tab.key]?.allowed;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`relative rounded-lg py-2 text-xs font-medium transition ${
                isActive
                  ? "accent-pill"
                  : "border border-transparent text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {tab.label}
              {isWindowLive && (
                <span
                  className="accent-bg absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full"
                  title="Aktivni termin"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Active vs Read-only Window Banner */}
      {tabPermission && !tabPermission.allowed && (
        <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#111114] px-3.5 py-2.5 text-xs text-zinc-400">
          <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
          <span>{tabPermission.reason}</span>
        </div>
      )}

      {/* Official SCVZ Discrepancy / Mid-week Change Proof Banner */}
      {tabChanges.length > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs">
          <div className="flex items-center gap-2 font-semibold text-amber-200">
            <GitCompareArrows className="h-4 w-4 text-amber-400" />
            SCVZ je naknadno promijenio jelovnik za ovaj termin
          </div>
          <p className="mt-1 text-[11px] text-amber-200/75">
            Uspoređeno s ranijim tjednim objavama ({MEAL_LABELS[activeTab]}):
          </p>
          <ul className="mt-2 space-y-1">
            {tabChanges.map((ch) => (
              <li
                key={ch.id}
                className="flex items-center justify-between gap-2 text-[11px]"
              >
                <span
                  className={
                    ch.change_type === "removed"
                      ? "text-red-300 line-through"
                      : "text-emerald-300"
                  }
                >
                  {ch.change_type === "removed" ? "− Uklonjeno:" : "+ Dodano:"}{" "}
                  {ch.dish_name}
                </span>
                <span className="font-mono-num text-[10px] text-zinc-400">
                  {new Date(ch.detected_at).toLocaleDateString("hr-HR", {
                    day: "2-digit",
                    month: "2-digit",
                  })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Search bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Pretraži jela..."
          className="w-full rounded-xl border border-white/[0.08] bg-[#111114] py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none"
        />
      </div>

      {/* ORDERS TAB: Reported live orders + clean read-only wall-sign reference menu */}
      {activeTab === "orders" ? (
        <section className="space-y-4">
          <div className="surface-card space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 accent-text" />
                <h2 className="text-sm font-semibold text-white">
                  Potvrđeno danas po narudžbi
                </h2>
              </div>
              {canConfirmTab && canAddNewItems && (
                <button
                  type="button"
                  onClick={() => setOrderPickerOpen((v) => !v)}
                  className="accent-pill inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Javi narudžbu
                </button>
              )}
            </div>

            {orderPickerOpen && canConfirmTab && canAddNewItems && (
              <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#0C0C0F] p-3">
                <p className="text-xs text-zinc-400">
                  Uzeo si npr. omlet ili pizzu, ili nečega danas nema za naručiti? Odaberi stavku:
                </p>
                <select
                  value={selectedOrderDishId}
                  onChange={(e) => setSelectedOrderDishId(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#141418] px-3 py-2 text-xs text-white"
                >
                  <option value="">Odaberi jelo po narudžbi...</option>
                  <optgroup label="Topla jela (15:00–17:30 • 20:00–21:00)">
                    {live.orderCatalog
                      .filter((c) => c.category === "order_hot")
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </optgroup>
                  <optgroup label="Jutarnje narudžbe (08:00–10:30)">
                    {live.orderCatalog
                      .filter((c) => c.category === "order_morning")
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </optgroup>
                </select>

                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { key: "available", label: "Može se naručiti" },
                      { key: "low", label: "Čeka se duže / pri kraju" },
                      { key: "sold_out", label: "Nema danas" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setSelectedOrderVote(opt.key)}
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium ${
                        selectedOrderVote === opt.key
                          ? "accent-pill"
                          : "border-white/10 bg-[#141418] text-zinc-400"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setOrderPickerOpen(false)}
                    className="px-2.5 py-1 text-xs text-zinc-400 hover:text-white"
                  >
                    Odustani
                  </button>
                  <button
                    type="button"
                    disabled={!selectedOrderDishId || Boolean(busyId)}
                    onClick={() =>
                      reportOrderItem(selectedOrderDishId, selectedOrderVote)
                    }
                    className="accent-btn rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                  >
                    Potvrdi (GPS)
                  </button>
                </div>
              </div>
            )}

            {tabEntries.length > 0 ? (
              <div className="space-y-2">
                {tabEntries.map((entry) => (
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
              <p className="text-xs text-zinc-500">
                {canAddNewItems
                  ? "Nitko još nije javio narudžbu za ovaj dan. Kad naručiš npr. omlet ili pizzu, klikni + Javi narudžbu."
                  : "Nitko još nije javio narudžbu za ovaj dan. Poveži profil ako želiš dodati stavku."}
              </p>
            )}
          </div>

          {/* Clean Read-only Reference Wall Sign Menu */}
          <div className="surface-card space-y-3.5 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Utensils className="h-4 w-4 text-zinc-400" />
                <h2 className="text-sm font-semibold text-white">
                  Stalna lista jela po narudžbi
                </h2>
              </div>
              <span className="text-[11px] text-zinc-500">Sa zida menze</span>
            </div>
            <p className="text-[11px] text-zinc-500">
              Kod narudžbe jela potrebno je pričekati pripremu. Ovaj popis služi kao pregled stalne ponude.
            </p>

            {(["order_hot", "order_morning"] as const).map((cat) => {
              const items = live.orderCatalog.filter(
                (c) =>
                  c.category === cat &&
                  (!search.trim() ||
                    c.name.toLowerCase().includes(search.trim().toLowerCase()))
              );
              if (items.length === 0) return null;
              return (
                <div key={cat} className="space-y-1.5">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    {cat === "order_hot"
                      ? "Topla ponuda (15:00–17:30 • 20:00–21:00)"
                      : "Jutarnja ponuda (08:00–10:30)"}
                  </h3>
                  <ul className="divide-y divide-white/[0.05] rounded-xl border border-white/[0.06] bg-[#0D0D10] px-3">
                    {items.map((dish) => (
                      <li
                        key={dish.id}
                        className="flex items-center justify-between py-2 text-xs text-zinc-300"
                      >
                        <span>{dish.name}</span>
                        {dish.historical_rating_count > 0 && (
                          <span className="font-mono-num text-[11px] text-amber-300">
                            ★ {Number(dish.historical_avg_rating).toFixed(1)}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        /* OFFICIAL MEAL TAB (Breakfast / Lunch / Dinner) */
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Jelovnik ({activeTabMeta.label})
            </h2>
            <span className="text-[11px] text-zinc-500">
              {canConfirmTab ? "Tapni jelo za status / ★" : "Samo pregled"}
            </span>
          </div>

          {tabEntries.length > 0 ? (
            <div className="space-y-2">
              {tabEntries.map((entry) => (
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
            <div className="surface-card space-y-1.5 p-4 text-xs text-zinc-400">
              <p className="flex items-center gap-1.5 font-medium text-zinc-200">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                Nema objavljenog službenog menija za ovaj termin
              </p>
              <p className="text-zinc-500">
                SCVZ povremeno zakasni s objavom tjednog jelovnika (pon–ned).{" "}
                {canConfirmPult && canAddNewItems
                  ? "Ako si u menzi, dodaj što ima putem + Dodaj ekstra."
                  : "Kad krene termin, registrirani korisnici u menzi mogu dodati što se poslužuje, a svi mogu potvrditi."}
              </p>
            </div>
          )}
        </section>
      )}

      {/* Extra off-menu dishes reported by registered students */}
      {(extraOffMenuEntries.length > 0 || canConfirmPult) && (
        <section className="surface-card space-y-2.5 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 accent-text" />
              <h2 className="text-sm font-semibold text-white">
                Dodatno izvan menija
              </h2>
            </div>
            {canConfirmPult && canAddNewItems && (
              <button
                type="button"
                onClick={() => setCustomOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
              >
                <Plus className="h-3 w-3 accent-text" />
                Prijavi jelo
              </button>
            )}
          </div>
          {extraOffMenuEntries.length > 0 ? (
            <div className="space-y-2">
              {extraOffMenuEntries.map((entry) => (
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
            <p className="text-xs text-zinc-500">
              {canAddNewItems
                ? "Ima nešto na liniji čega nema na službenom meniju? Odaberi iz kataloga ili upiši — kad potvrde 3 studenta, dobivaš +15 bodova."
                : "Još nema prijavljenih ekstra jela danas."}
            </p>
          )}
        </section>
      )}

      {/* Danas na pultu: Kolači, Voće, Peciva (2-step multi-select confirmation!) */}
      <section id="pult" className="space-y-3 pt-1">
        <div>
          <h2 className="text-sm font-semibold text-white">
            Na pultu i kod blagajni (kolači, voće, peciva)
          </h2>
          <p className="text-xs text-zinc-500">
            {canConfirmPult && canAddNewItems
              ? "Označi što vidiš u vitrini ili kod blagajni, pa potvrdi dolje (nema slučajnog klika). Postaje potvrđeno kad jave 3 studenta."
              : canConfirmPult
                ? "Tapni već prijavljenu stavku da potvrdiš ili opovrgneš. Za dodavanje novih stavki poveži profil."
                : "Prikaz potvrđenih stavki za odabrani dan."}
          </p>
        </div>

        {/* Confirmation bar when registered user selected 1+ pult items */}
        {canConfirmPult && canAddNewItems && pendingPultIds.length > 0 && (
          <div className="accent-pill flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs">
            <span>
              Odabrano:{" "}
              <strong className="font-mono-num">{pendingPultIds.length}</strong>{" "}
              {pendingPultIds.length === 1 ? "stavka" : "stavke"}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPendingPultIds([])}
                className="text-zinc-300 hover:text-white"
              >
                Odustani
              </button>
              <button
                type="button"
                disabled={busyId === "pult-batch"}
                onClick={confirmPendingPult}
                className="accent-btn inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                {busyId === "pult-batch" ? "Šaljem..." : "Potvrdi (GPS)"}
              </button>
            </div>
          </div>
        )}

        {pultGroups.map((group) => {
          const items = live.pultCatalog.filter((c) => c.category === group.category);
          if (items.length === 0) return null;

          const activeEntries = items
            .map((i) => pultEntriesByDishId.get(i.id))
            .filter((e): e is NonNullable<typeof e> => Boolean(e));
          const unreported = items.filter((i) => !pultEntriesByDishId.has(i.id));

          return (
            <div key={group.category} className="surface-card space-y-2.5 p-3.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                {group.title}
              </h3>

              {activeEntries.length > 0 && (
                <div className="space-y-2">
                  {activeEntries.map((entry) => (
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
              )}

              {canConfirmPult && canAddNewItems && unreported.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {unreported.map((dish) => {
                    const isSelected = pendingPultIds.includes(dish.id);
                    return (
                      <button
                        key={dish.id}
                        type="button"
                        disabled={Boolean(busyId)}
                        onClick={() => togglePendingPult(dish.id)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                          isSelected
                            ? "accent-pill font-medium"
                            : "border-dashed border-white/15 bg-[#0D0D10] text-zinc-300 hover:border-white/30 hover:text-white"
                        }`}
                      >
                        {isSelected ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Plus className="h-3 w-3 accent-text" />
                        )}
                        {dish.name}
                      </button>
                    );
                  })}
                </div>
              )}

              {(!canConfirmPult || !canAddNewItems) && activeEntries.length === 0 && (
                <p className="text-xs text-zinc-500">Nema prijava za ovaj dan.</p>
              )}
            </div>
          );
        })}
      </section>
    </main>
  );
}
