"use client";

import { ArrowLeft, Check, Plus, Shield, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";

interface AdminState {
  zagrebDate: string;
  todayMenu: Array<{
    id: string;
    meal_period: string;
    menu_group: string | null;
    source: string;
    availability_status: string;
    dish: { id: string; name: string; category: string } | null;
  }>;
  uncuratedDishes: Array<{
    id: string;
    name: string;
    category: string;
  }>;
  lowTrustProfiles: Array<{
    id: string;
    handle: string;
    display_name: string | null;
    trust_score: number;
    reports_total: number;
    reports_accurate: number;
  }>;
}

export default function AdminPage() {
  const { toast } = useApp();
  const [data, setData] = useState<AdminState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [dishName, setDishName] = useState("");
  const [dishCategory, setDishCategory] = useState<"main" | "soup" | "side" | "salad" | "dessert">("main");
  const [mealPeriod, setMealPeriod] = useState<"breakfast" | "lunch" | "dinner">("lunch");

  const [overrideDate, setOverrideDate] = useState("");
  const [overrideClosed, setOverrideClosed] = useState(false);
  const [overrideOpen, setOverrideOpen] = useState("09:00");
  const [overrideClose, setOverrideClose] = useState("16:00");
  const [overrideNote, setOverrideNote] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin", { cache: "no-store" });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setError(err.error ?? "Nemaš administratorska prava.");
      return;
    }
    setData(await res.json());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function runAction(payload: Record<string, unknown>, okMsg: string) {
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const out = await res.json();
    if (!res.ok) {
      toast(out.error ?? "Greška.", "error");
      return;
    }
    toast(okMsg, "success");
    await load();
  }

  if (error) {
    return (
      <main className="flex flex-1 flex-col gap-4 px-4 pt-6 md:px-6">
        <Link
          href="/profil"
          className="inline-flex items-center gap-1.5 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Natrag na profil
        </Link>
        <div className="surface-card p-5 text-sm text-[var(--fg)]">
          {error}
          <p className="mt-2 text-xs text-[var(--fg-subtle)]">
            Za admin pristup postavi <code className="font-mono-num">role = &apos;admin&apos;</code> na svom retku u tablici <code className="font-mono-num">profiles</code> u Supabaseu.
          </p>
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="px-4 pt-6 md:px-6">
        <div className="h-48 animate-pulse rounded-2xl bg-[var(--surface)]" />
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col gap-4 px-4 pt-4 md:px-6 md:pt-7">
      <div className="flex items-center justify-between">
        <Link
          href="/profil"
          className="inline-flex items-center gap-1.5 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Profil
        </Link>
        <span className="inline-flex items-center gap-1 font-mono-num text-xs text-[var(--q-med)]">
          <Shield className="h-3.5 w-3.5" />
          Admin · {data.zagrebDate}
        </span>
      </div>

      {/* Add official dish manually */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!dishName.trim()) return;
          runAction(
            {
              action: "add_daily_dish",
              name: dishName.trim(),
              category: dishCategory,
              meal_period: mealPeriod,
            },
            "Jelo dodano u današnji službeni meni."
          );
          setDishName("");
        }}
        className="surface-card space-y-3 p-4"
      >
        <h2 className="text-sm font-semibold text-white">
          Ručni unos današnjeg jela (backup za scraper)
        </h2>
        <input
          type="text"
          value={dishName}
          onChange={(e) => setDishName(e.target.value)}
          placeholder="Naziv jela (npr. Pileći bečki odrezak)"
          className="w-full rounded-xl border border-white/10 bg-[#09090B] px-3 py-2 text-sm text-white"
        />
        <div className="grid grid-cols-2 gap-2">
          <select
            value={mealPeriod}
            onChange={(e) => setMealPeriod(e.target.value as "breakfast" | "lunch" | "dinner")}
            className="rounded-xl border border-white/10 bg-[#09090B] px-3 py-2 text-xs text-white"
          >
            <option value="breakfast">Doručak</option>
            <option value="lunch">Ručak</option>
            <option value="dinner">Večera</option>
          </select>
          <select
            value={dishCategory}
            onChange={(e) =>
              setDishCategory(e.target.value as "main" | "soup" | "side" | "salad" | "dessert")
            }
            className="rounded-xl border border-white/10 bg-[#09090B] px-3 py-2 text-xs text-white"
          >
            <option value="main">Glavno jelo</option>
            <option value="soup">Juha</option>
            <option value="side">Prilog</option>
            <option value="salad">Salata</option>
            <option value="dessert">Kolač / Desert</option>
          </select>
        </div>
        <button
          type="submit"
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#3F8F5C] py-2 text-xs font-semibold text-white"
        >
          <Plus className="h-3.5 w-3.5" />
          Dodaj na današnji meni
        </button>
      </form>

      {/* Today's menu management */}
      <section className="surface-card space-y-2 p-4">
        <h2 className="text-sm font-semibold text-white">
          Današnji meni ({data.todayMenu.length})
        </h2>
        <div className="divide-y divide-white/[0.06]">
          {data.todayMenu.map((item) => (
            <div key={item.id} className="flex items-center justify-between py-2 text-xs">
              <div>
                <p className="text-zinc-200">{item.dish?.name}</p>
                <p className="text-[11px] text-zinc-500">
                  {item.meal_period} • {item.source} • {item.availability_status}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  runAction(
                    { action: "delete_daily_entry", entry_id: item.id },
                    "Stavka obrisana."
                  )
                }
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Holiday / Special schedule override */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!overrideDate) return;
          runAction(
            {
              action: "update_schedule_override",
              override_date: overrideDate,
              is_closed: overrideClosed,
              open_time: overrideOpen,
              close_time: overrideClose,
              note: overrideNote || undefined,
            },
            "Iznimka radnog vremena spremljena."
          );
        }}
        className="surface-card space-y-3 p-4"
      >
        <h2 className="text-sm font-semibold text-white">
          Blagdani / iznimka radnog vremena
        </h2>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="date"
            value={overrideDate}
            onChange={(e) => setOverrideDate(e.target.value)}
            className="rounded-xl border border-white/10 bg-[#09090B] px-3 py-2 text-xs text-white"
          />
          <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#09090B] px-3 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={overrideClosed}
              onChange={(e) => setOverrideClosed(e.target.checked)}
              className="accent-[#3F8F5C]"
            />
            Zatvoreno cijeli dan
          </label>
        </div>
        {!overrideClosed && (
          <div className="grid grid-cols-2 gap-2">
            <input
              type="time"
              value={overrideOpen}
              onChange={(e) => setOverrideOpen(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#09090B] px-3 py-2 text-xs text-white"
            />
            <input
              type="time"
              value={overrideClose}
              onChange={(e) => setOverrideClose(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#09090B] px-3 py-2 text-xs text-white"
            />
          </div>
        )}
        <input
          type="text"
          value={overrideNote}
          onChange={(e) => setOverrideNote(e.target.value)}
          placeholder="Napomena (npr. Dan državnosti)"
          className="w-full rounded-xl border border-white/10 bg-[#09090B] px-3 py-2 text-xs text-white"
        />
        <button
          type="submit"
          className="w-full rounded-xl border border-white/15 bg-[#18181E] py-2 text-xs font-semibold text-white hover:bg-[#22222B]"
        >
          Spremi iznimku
        </button>
      </form>

      {/* Uncurated dishes promotion */}
      {data.uncuratedDishes.length > 0 && (
        <section className="surface-card space-y-2 p-4">
          <h2 className="text-sm font-semibold text-white">
            Korisnički dodana jela (za promociju u stalni katalog)
          </h2>
          {data.uncuratedDishes.map((d) => (
            <div key={d.id} className="flex items-center justify-between text-xs">
              <span className="text-zinc-200">
                {d.name} <span className="text-zinc-500">({d.category})</span>
              </span>
              <button
                type="button"
                onClick={() =>
                  runAction(
                    { action: "promote_dish", dish_id: d.id },
                    "Jelo promovirano u stalni katalog."
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-300"
              >
                <Check className="h-3 w-3" />
                Odobri
              </button>
            </div>
          ))}
        </section>
      )}

      {/* Anti-troll overview */}
      {data.lowTrustProfiles.length > 0 && (
        <section className="surface-card space-y-2 p-4">
          <h2 className="text-sm font-semibold text-white">
            Snižena težina glasa (Anti-troll nadzor)
          </h2>
          {data.lowTrustProfiles.map((p) => (
            <div key={p.id} className="flex items-center justify-between text-xs">
              <span className="text-zinc-300">@{p.handle}</span>
              <span className="font-mono-num text-amber-300">
                trust {Number(p.trust_score).toFixed(2)} ({p.reports_accurate}/{p.reports_total})
              </span>
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
