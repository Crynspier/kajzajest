"use client";

import { useState } from "react";
import { type DailyMenuEntry, useApp } from "@/components/AppProvider";
import { BottomSheet } from "@/components/BottomSheet";
import {
  IconCheck,
  IconLock,
  IconStar,
  IconUndo,
  IconX,
} from "@/components/Icons";
import { CROWDSOURCED_CONFIRM_MIN_USERS } from "@/lib/algorithms";
import type { MealConfirmPermission } from "@/lib/schedule";

interface DishRowProps {
  entry: DailyMenuEntry;
  userRating?: number;
  userVote?: "available" | "low" | "sold_out";
  permission?: MealConfirmPermission;
  allowRating?: boolean;
  hideGroupTag?: boolean;
}

const SOURCE_LABELS = {
  official: "Službeno",
  crowdsourced: "Prijavili studenti",
  permanent_order: "Po narudžbi",
} as const;

function isAlwaysPresentStaple(name: string): boolean {
  const low = name.toLowerCase();
  return /\b(puding|jogurt)\b/.test(low);
}

export function DishRow({
  entry,
  userRating,
  userVote,
  permission,
  allowRating = true,
  hideGroupTag = false,
}: DishRowProps) {
  const {
    getGpsPosition,
    getTurnstileToken,
    ensureAuthSession,
    live,
    refreshLive,
    toast,
  } = useApp();
  const [busy, setBusy] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  const canVote = permission ? permission.allowed : true;
  const dishName = entry.dish?.name ?? "Nepoznato jelo";
  const isStaple = isAlwaysPresentStaple(dishName);
  const isSoldOut = !isStaple && entry.availability_status === "sold_out";
  const isLow = !isStaple && entry.availability_status === "low";
  const isUnconfirmed = entry.availability_status === "unconfirmed";

  async function voteStatus(vote: "available" | "low" | "sold_out") {
    if (busy) return;
    setBusy(true);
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
          entry_id: entry.id,
          vote,
          ...gps,
          turnstileToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error ?? "Glas nije spremljen.", "error");
        return;
      }
      toast(data.message ?? "Status ažuriran.", "success");
      await refreshLive();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Potrebna je GPS lokacija.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  async function withdrawVote() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/menu/vote", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entry_id: entry.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error ?? "Povlačenje nije uspjelo.", "error");
        return;
      }
      toast(data.message ?? "Prijava povučena.", "info");
      setSheetOpen(false);
      await refreshLive();
    } finally {
      setBusy(false);
    }
  }

  async function submitRating(stars: number) {
    if (busy) return;
    setBusy(true);
    try {
      const hasSession = await ensureAuthSession();
      if (!hasSession) {
        toast("Nije moguće pokrenuti sesiju. Pokušaj ponovno.", "error");
        return;
      }
      let gpsPayload: Record<string, unknown> = {};
      if (!live.checkIn.active) {
        gpsPayload = { ...(await getGpsPosition()) };
      }
      const res = await fetch("/api/menu/rate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entry_id: entry.id,
          stars,
          ...gpsPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error ?? "Ocjena nije spremljena.", "error");
        return;
      }
      toast(
        data.pointsAwarded > 0
          ? `Ocijenjeno (${stars}★) +${data.pointsAwarded} bodova.`
          : `Ocijenjeno (${stars}★).`,
        "success"
      );
      await refreshLive();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Potrebna je potvrda lokacije.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  const groupTag = entry.menu_group
    ? entry.menu_group
    : SOURCE_LABELS[entry.source];

  const hasRatingMeta =
    entry.today_rating_count > 0 ||
    Boolean(entry.dish && entry.dish.historical_rating_count > 0);

  return (
    <>
      <button
        type="button"
        onClick={() => setSheetOpen(true)}
        className={`pressable group flex min-h-[44px] w-full items-center justify-between gap-3 text-left hover:bg-[var(--surface-raised)]/50 ${
          hideGroupTag ? "py-2.5" : "py-3"
        }`}
      >
        <div className="min-w-0 flex-1">
          {(!hideGroupTag || hasRatingMeta) && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-num text-[10px] text-[var(--fg-subtle)]">
              {!hideGroupTag && <span>{groupTag}</span>}
              {!hideGroupTag && entry.source === "crowdsourced" && entry.menu_group && (
                <span>· Studenti</span>
              )}
              {entry.today_rating_count > 0 ? (
                <span className="inline-flex items-center gap-0.5 text-[var(--q-med)]">
                  <IconStar filled className="h-2.5 w-2.5" />
                  {Number(entry.today_rating_avg).toFixed(1)} ({entry.today_rating_count})
                </span>
              ) : entry.dish && entry.dish.historical_rating_count > 0 ? (
                <span className="inline-flex items-center gap-0.5 text-[var(--fg-subtle)]">
                  <IconStar className="h-2.5 w-2.5" />
                  {Number(entry.dish.historical_avg_rating).toFixed(1)}
                </span>
              ) : null}
            </div>
          )}

          <p
            className={`${!hideGroupTag || hasRatingMeta ? "mt-0.5" : ""} text-[14.5px] leading-snug ${
              isSoldOut
                ? "text-[var(--fg-subtle)] line-through"
                : "text-[var(--fg)] group-hover:text-[var(--brand-fg)]"
            }`}
          >
            {dishName}
          </p>
        </div>

        <div className="shrink-0 font-mono-num text-[11px]">
          {isSoldOut ? (
            <span className="text-[var(--q-red)]">NESTALO</span>
          ) : isLow ? (
            <span className="text-[var(--q-med)]">PRI KRAJU</span>
          ) : isUnconfirmed ? (
            <span className="rounded-full border border-[var(--border-strong)] px-2 py-0.5 text-[10px] text-[var(--fg-muted)]">
              Potvrdi {entry.available_votes}/{CROWDSOURCED_CONFIRM_MIN_USERS}
            </span>
          ) : userRating ? (
            <span className="inline-flex items-center gap-0.5 text-[var(--q-med)]">
              <IconStar filled className="h-3 w-3" />
              {userRating}
            </span>
          ) : allowRating ? (
            <span className="text-[var(--fg-subtle)] group-hover:text-[var(--fg-muted)]">
              Ocijeni ›
            </span>
          ) : (
            <span className="text-[var(--fg-subtle)] group-hover:text-[var(--fg-muted)]">
              Detalji ›
            </span>
          )}
        </div>
      </button>

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={dishName}
        subtitle={
          isStaple
            ? "Stalna stavka kod pulta"
            : `${SOURCE_LABELS[entry.source]} · ${
                isSoldOut
                  ? "Označeno kao nestalo"
                  : isLow
                    ? "Pri kraju"
                    : isUnconfirmed
                      ? `Čeka potvrdu (${entry.available_votes}/${CROWDSOURCED_CONFIRM_MIN_USERS})`
                      : `Dostupno (${entry.available_votes} potvrda)`
              }`
        }
      >
        <div className="space-y-5">
          {/* Availability voting (omitted for always-present counter staples like puding/jogurt) */}
          {isStaple ? (
            <p className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-xs text-[var(--fg-muted)]">
              Ova stavka je redovito dostupna kod pulta pa nije potrebno prijavljivati ima li je.
            </p>
          ) : (
            <div className="space-y-2">
              <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                Stanje na liniji
              </p>
              {canVote ? (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => voteStatus("available")}
                      className={`pressable flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border py-3 text-xs font-medium disabled:opacity-50 ${
                        userVote === "available"
                          ? "accent-pill"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg)] hover:border-[var(--brand-border)]"
                      }`}
                    >
                      <IconCheck className="h-4 w-4 text-[var(--q-low)]" />
                      <span>
                        {isUnconfirmed ? "Potvrdi" : "Ima"} ({entry.available_votes})
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => voteStatus("low")}
                      className={`pressable flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border py-3 text-xs font-medium disabled:opacity-50 ${
                        userVote === "low"
                          ? "border-[var(--q-med)] bg-[var(--surface-raised)] text-[var(--q-med)]"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg)] hover:border-[var(--q-med)]"
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: "var(--q-med)" }}
                      />
                      <span>Pri kraju ({entry.low_votes})</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => voteStatus("sold_out")}
                      className={`pressable flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border py-3 text-xs font-medium disabled:opacity-50 ${
                        userVote === "sold_out"
                          ? "border-[var(--q-red)] bg-[var(--surface-raised)] text-[var(--q-red)]"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg)] hover:border-[var(--q-red)]"
                      }`}
                    >
                      <IconX className="h-4 w-4 text-[var(--q-red)]" />
                      <span>Nestalo ({entry.sold_out_votes})</span>
                    </button>
                  </div>

                  {userVote && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={withdrawVote}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] py-2 text-xs text-[var(--fg-muted)] transition hover:text-[var(--fg)] disabled:opacity-50"
                    >
                      <IconUndo className="h-3.5 w-3.5" />
                      <span>Povuci moju prijavu</span>
                    </button>
                  )}
                </>
              ) : (
                <p className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-xs text-[var(--fg-muted)]">
                  <IconLock className="h-3.5 w-3.5 shrink-0 text-[var(--fg-subtle)]" />
                  <span>
                    {permission?.reason ?? "Potvrđivanje trenutno nije dostupno."}
                  </span>
                </p>
              )}
            </div>
          )}

          {/* Daily star rating (1–5) */}
          {allowRating && (
            <div className="space-y-2 border-t border-[var(--border)] pt-4">
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                  Tvoja ocjena danas
                </p>
                {entry.today_rating_count > 0 && (
                  <span className="font-mono-num text-[11px] text-[var(--fg-muted)]">
                    Prosjek danas: {Number(entry.today_rating_avg).toFixed(1)} (
                    {entry.today_rating_count})
                  </span>
                )}
              </div>

              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = (userRating ?? 0) >= star;
                  return (
                    <button
                      key={star}
                      type="button"
                      disabled={busy}
                      onClick={() => submitRating(star)}
                      aria-label={`Ocijeni ${star} od 5`}
                      className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 transition disabled:opacity-50 ${
                        userRating === star
                          ? "border-[var(--q-med)] bg-[var(--surface-raised)] text-[var(--q-med)]"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <IconStar
                        filled={active}
                        className={`h-4 w-4 ${
                          active ? "text-[var(--q-med)]" : "text-[var(--fg-subtle)]"
                        }`}
                      />
                      <span className="font-mono-num text-[11px]">{star}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </BottomSheet>
    </>
  );
}
