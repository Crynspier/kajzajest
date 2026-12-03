"use client";

import { AlertTriangle, Check, Clock, Lock, Star, Undo2, X } from "lucide-react";
import { useState } from "react";
import { type DailyMenuEntry, useApp } from "@/components/AppProvider";
import { CROWDSOURCED_CONFIRM_MIN_USERS } from "@/lib/algorithms";
import type { MealConfirmPermission } from "@/lib/schedule";

interface DishRowProps {
  entry: DailyMenuEntry;
  userRating?: number;
  userVote?: "available" | "low" | "sold_out";
  permission?: MealConfirmPermission;
  allowRating?: boolean;
}

const SOURCE_LABELS = {
  official: "Službeno",
  crowdsourced: "Prijavili studenti",
  permanent_order: "Po narudžbi",
} as const;

export function DishRow({
  entry,
  userRating,
  userVote,
  permission,
  allowRating = true,
}: DishRowProps) {
  const { getGpsPosition, getTurnstileToken, live, refreshLive, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [showActions, setShowActions] = useState(false);

  const canVote = permission ? permission.allowed : true;

  const dishName = entry.dish?.name ?? "Nepoznato jelo";
  const isSoldOut = entry.availability_status === "sold_out";
  const isLow = entry.availability_status === "low";
  const isUnconfirmed = entry.availability_status === "unconfirmed";

  async function voteStatus(vote: "available" | "low" | "sold_out") {
    if (busy) return;
    setBusy(true);
    try {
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
      toast(data.message ?? "Status ažuriran!", "success");
      await refreshLive();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Potrebna je GPS lokacija.", "error");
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
      setShowActions(false);
      await refreshLive();
    } finally {
      setBusy(false);
    }
  }

  async function submitRating(stars: number) {
    if (busy) return;
    setBusy(true);
    try {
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
          ? `Ocijenjeno (${stars}★) +${data.pointsAwarded} bodova!`
          : `Ocijenjeno (${stars}★).`,
        "success"
      );
      await refreshLive();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Potrebna je potvrda lokacije.", "error");
    } finally {
      setBusy(false);
    }
  }

  const confidenceBarColor = isSoldOut
    ? "bg-red-500"
    : isLow
      ? "bg-amber-400"
      : entry.confidence_score >= 70
        ? "bg-emerald-500"
        : "bg-zinc-500";

  return (
    <div
      className={`rounded-xl border px-3.5 py-3 transition-colors ${
        isSoldOut
          ? "border-red-500/20 bg-[#140F10]"
          : "border-white/[0.07] bg-[#121216] hover:border-white/[0.12]"
      }`}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={() => setShowActions((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setShowActions((v) => !v);
          }
        }}
        className="flex cursor-pointer items-start justify-between gap-3"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h4
              className={`truncate text-sm font-medium ${
                isSoldOut ? "text-zinc-500 line-through" : "text-zinc-100"
              }`}
            >
              {dishName}
            </h4>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-zinc-500">
            <span>{SOURCE_LABELS[entry.source]}</span>

            {/* Confidence indicator */}
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-10 overflow-hidden rounded-full bg-white/[0.08]">
                <span
                  className={`block h-full rounded-full ${confidenceBarColor}`}
                  style={{ width: `${entry.confidence_score}%` }}
                />
              </span>
              <span className="font-mono-num text-zinc-400">
                {entry.confidence_score}%
              </span>
            </span>

            {/* Daily & historical star ratings */}
            {entry.today_rating_count > 0 ? (
              <span className="inline-flex items-center gap-1 font-mono-num text-amber-300">
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                {Number(entry.today_rating_avg).toFixed(1)}
                <span className="text-zinc-500">({entry.today_rating_count})</span>
              </span>
            ) : entry.dish && entry.dish.historical_rating_count > 0 ? (
              <span className="inline-flex items-center gap-1 font-mono-num text-zinc-400">
                <Star className="h-3 w-3 text-zinc-500" />
                {Number(entry.dish.historical_avg_rating).toFixed(1)} prosjek
              </span>
            ) : null}
          </div>
        </div>

        {/* Status badge */}
        <div className="shrink-0">
          {isSoldOut ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-red-500/30 bg-red-500/15 px-2 py-0.5 text-[11px] font-semibold text-red-300">
              <X className="h-3 w-3" />
              Nestalo
            </span>
          ) : isLow ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
              <AlertTriangle className="h-3 w-3" />
              Pri kraju
            </span>
          ) : isUnconfirmed ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-zinc-300">
              <Clock className="h-3 w-3 text-zinc-400" />
              Čeka potvrdu ({entry.available_votes}/{CROWDSOURCED_CONFIRM_MIN_USERS})
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
              <Check className="h-3 w-3" />
              Ima
            </span>
          )}
        </div>
      </div>

      {/* Expandable 1-tap controls: availability (only when active window) + daily star rating */}
      {showActions && (
        <div className="mt-3 space-y-2.5 border-t border-white/[0.06] pt-3">
          {canVote ? (
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => voteStatus("available")}
                className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                  userVote === "available"
                    ? "border-emerald-400/60 bg-emerald-500/25 text-emerald-200"
                    : "border-emerald-500/25 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                }`}
              >
                <Check className="h-3.5 w-3.5" />
                {isUnconfirmed ? "Potvrdi" : "Ima"} ({entry.available_votes})
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => voteStatus("low")}
                className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                  userVote === "low"
                    ? "border-amber-400/60 bg-amber-500/25 text-amber-200"
                    : "border-amber-500/25 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Pri kraju ({entry.low_votes})
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => voteStatus("sold_out")}
                className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                  userVote === "sold_out"
                    ? "border-red-400/60 bg-red-500/25 text-red-200"
                    : "border-red-500/25 bg-red-500/10 text-red-300 hover:bg-red-500/20"
                }`}
              >
                <X className="h-3.5 w-3.5" />
                Nestalo ({entry.sold_out_votes})
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-[#0D0D10] px-3 py-2 text-[11px] text-zinc-400">
              <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
              <span>
                {permission?.reason ??
                  "Potvrđivanje statusa dostupno je samo tijekom aktivnog termina."}
              </span>
            </div>
          )}

          {userVote && (
            <button
              type="button"
              disabled={busy}
              onClick={withdrawVote}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] py-1.5 text-xs font-medium text-zinc-300 transition hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Povuci moju prijavu
            </button>
          )}

          {allowRating && (
            <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#0D0D10] px-3 py-2">
              <span className="text-[11px] text-zinc-400">
                {userRating ? `Tvoja ocjena danas: ${userRating}★` : "Ocijeni danas"}
              </span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={busy}
                    onClick={() => submitRating(n)}
                    aria-label={`Ocijeni ${n} zvjezdica`}
                    className="rounded p-1 transition hover:bg-white/[0.08] disabled:opacity-50"
                  >
                    <Star
                      className={`h-4 w-4 ${
                        (userRating ?? 0) >= n
                          ? "fill-amber-400 text-amber-400"
                          : "text-zinc-600 hover:text-amber-300"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
