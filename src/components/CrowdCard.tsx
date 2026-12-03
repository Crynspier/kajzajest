"use client";

import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  MapPin,
  Radio,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useState } from "react";
import { type LineStatePayload, useApp } from "@/components/AppProvider";
import {
  LINE_2_MODES,
  type Line2Mode,
  type LineCode,
  QUEUE_STAGES,
  type QueueStage,
} from "@/lib/constants";

function formatRelativeMin(iso: string | null): string {
  if (!iso) return "Nema live prijava";
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (diffMin === 0) return "Upravo sad";
  if (diffMin === 1) return "Prije 1 min";
  return `Prije ${diffMin} min`;
}

const TONE_STYLES = {
  green: {
    bar: "bg-emerald-500",
    badge: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
  },
  lime: {
    bar: "bg-lime-400",
    badge: "border-lime-500/25 bg-lime-500/10 text-lime-300",
    dot: "bg-lime-400",
  },
  amber: {
    bar: "bg-amber-400",
    badge: "border-amber-500/25 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
  },
  red: {
    bar: "bg-red-500",
    badge: "border-red-500/25 bg-red-500/10 text-red-300",
    dot: "bg-red-500",
  },
} as const;

const CONFIDENCE_TEXT = {
  high: "Visoka sigurnost",
  medium: "Srednja sigurnost",
  low: "Niska sigurnost",
  estimate: "Procjena sustava",
} as const;

interface CrowdCardProps {
  lineCode: LineCode;
  state: LineStatePayload | null;
}

export function CrowdCard({ lineCode, state }: CrowdCardProps) {
  const { live, getGpsPosition, getTurnstileToken, refreshLive, toast } = useApp();
  const [expanded, setExpanded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedMode, setSelectedMode] = useState<Line2Mode>(
    state?.line_2_mode ?? "orders"
  );

  const schedule = live.schedule;
  const isMenzaClosed = Boolean(schedule && !schedule.isOpen);
  const isLine2 = lineCode === "line_2";
  const stage = (state?.current_stage ?? (isLine2 ? 0 : 1)) as QueueStage;
  const stageMeta = QUEUE_STAGES[stage];
  const tone = TONE_STYLES[stageMeta.tone];
  const line2Mode = state?.line_2_mode ?? "closed";
  const isClosedCard = isMenzaClosed || (isLine2 && line2Mode === "closed");

  async function submitReport(nextStage: QueueStage, modeOverride?: Line2Mode) {
    if (submitting) return;
    setSubmitting(true);
    try {
      const [gps, turnstileToken] = await Promise.all([
        getGpsPosition(),
        getTurnstileToken(),
      ]);
      const res = await fetch("/api/crowd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          line_code: lineCode,
          queue_stage: nextStage,
          line_2_mode: isLine2 ? (modeOverride ?? selectedMode) : null,
          ...gps,
          turnstileToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error ?? "Prijava nije uspjela.", "error");
        return;
      }
      toast(data.message ?? "Prijava spremljena!", "success");
      setExpanded(false);
      await refreshLive();
    } catch (err) {
      toast(err instanceof Error ? err.message : "GPS provjera nije uspjela.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="surface-card overflow-hidden">
      <div className="p-4">
        {/* Card header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                {isLine2 ? "Red 2 • Druga linija" : "Red 1 • Glavna linija"}
              </span>
              {isMenzaClosed ? (
                <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-zinc-500">
                  ZATVORENO
                </span>
              ) : state?.is_live ? (
                <span className="accent-pill inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium">
                  <Radio className="h-2.5 w-2.5" />
                  UŽIVO
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-zinc-400">
                  PROCJENA
                </span>
              )}
            </div>

            {isMenzaClosed ? (
              <div className="mt-2">
                <p className="text-lg font-semibold tracking-tight text-zinc-300">
                  Trenutno zatvoreno
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {schedule?.nextWindow ? (
                    <>
                      Otvara se u{" "}
                      <span className="font-mono-num text-zinc-300">
                        {schedule.openTime}
                      </span>{" "}
                      • Radno vrijeme danas:{" "}
                      <span className="font-mono-num">
                        {schedule.openTime}–{schedule.closeTime}
                      </span>
                    </>
                  ) : (
                    <>
                      Radno vrijeme:{" "}
                      <span className="font-mono-num">
                        pon–pet 08–22 • sub 09–22 • ned 10–22
                      </span>
                    </>
                  )}
                </p>
              </div>
            ) : isClosedCard ? (
              <div className="mt-2">
                <p className="text-lg font-semibold tracking-tight text-zinc-300">
                  Trenutno zatvoreno
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Radi samo glavni red. Druga linija otvara se za narudžbe ili u najvećoj gužvi.
                </p>
              </div>
            ) : (
              <div className="mt-2 flex items-baseline gap-2.5">
                <span className="font-mono-num text-2xl font-semibold tracking-tight text-white">
                  {stageMeta.waitText}
                </span>
                <span className="text-sm font-medium text-zinc-300">
                  {stageMeta.label}
                </span>
              </div>
            )}
          </div>

          {!isClosedCard && (
            <span
              className={`shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold ${tone.badge}`}
            >
              {stageMeta.shortLabel}
            </span>
          )}
        </div>

        {/* Line 2 active mode badge */}
        {isLine2 && !isClosedCard && (
          <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs text-zinc-300">
            <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
            <span>{LINE_2_MODES[line2Mode].label}</span>
          </div>
        )}

        {/* 4-segment queue meter */}
        {!isClosedCard && (
          <div className="mt-3.5 grid grid-cols-4 gap-1.5" aria-label={`Razina gužve ${stage + 1} od 4`}>
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={`h-1.5 rounded-full transition-colors ${
                  idx <= stage ? tone.bar : "bg-white/[0.07]"
                }`}
              />
            ))}
          </div>
        )}

        {/* Metadata row (hidden when entire menza is closed) */}
        {!isMenzaClosed && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {formatRelativeMin(state?.last_report_at ?? null)}
              </span>
              <span className="tabular">
                {CONFIDENCE_TEXT[state?.confidence_label ?? "estimate"]}
                {state && state.recent_report_count > 0
                  ? ` • ${state.recent_report_count} ${
                      state.recent_report_count === 1 ? "prijava" : "prijave"
                    }`
                  : ""}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08]"
            >
              {isClosedCard ? "Otvorio se?" : "Prijavi stanje"}
              {expanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        )}

        {/* 1-tap quick confirmation bar when live & open */}
        {!isClosedCard && state?.is_live && !expanded && (
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
            <span className="text-[11px] text-zinc-400">U menzi si?</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitReport(stage, isLine2 ? line2Mode : undefined)}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                Točno
              </button>
              {stage > 0 && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() =>
                    submitReport((stage - 1) as QueueStage, isLine2 ? line2Mode : undefined)
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.08] disabled:opacity-50"
                >
                  <TrendingDown className="h-3.5 w-3.5" />
                  Kraći
                </button>
              )}
              {stage < 3 && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() =>
                    submitReport((stage + 1) as QueueStage, isLine2 ? line2Mode : undefined)
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.08] disabled:opacity-50"
                >
                  <TrendingUp className="h-3.5 w-3.5" />
                  Dulji
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Expandable report drawer */}
      {expanded && !isMenzaClosed && (
        <div className="border-t border-white/[0.08] bg-[#0D0D10] p-4">
          {isLine2 && (
            <div className="mb-3">
              <p className="mb-2 text-xs font-medium text-zinc-400">
                Status druge linije
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {(["closed", "orders", "both_open"] as Line2Mode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setSelectedMode(mode);
                      if (mode === "closed") {
                        submitReport(0, "closed");
                      }
                    }}
                    disabled={submitting}
                    className={`rounded-lg border px-2 py-2 text-center text-xs font-medium transition ${
                      selectedMode === mode
                        ? "accent-pill"
                        : "border-white/10 bg-[#151519] text-zinc-300 hover:bg-[#1C1C22]"
                    }`}
                  >
                    {LINE_2_MODES[mode].label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(!isLine2 || selectedMode !== "closed") && (
            <>
              <p className="mb-2 text-xs font-medium text-zinc-400">
                Dokle je red? (1 klik za prijavu)
              </p>
              <div className="grid grid-cols-2 gap-2">
                {([0, 1, 2, 3] as QueueStage[]).map((s) => {
                  const m = QUEUE_STAGES[s];
                  const t = TONE_STYLES[m.tone];
                  return (
                    <button
                      key={s}
                      type="button"
                      disabled={submitting}
                      onClick={() => submitReport(s)}
                      className="flex flex-col items-start rounded-xl border border-white/10 bg-[#141418] p-3 text-left transition hover:border-white/20 hover:bg-[#1A1A20] disabled:opacity-50"
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="font-mono-num text-sm font-semibold text-white">
                          {m.waitText}
                        </span>
                        <span className={`h-2 w-2 rounded-full ${t.dot}`} />
                      </div>
                      <span className="mt-1 text-xs text-zinc-300">{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          <p className="mt-3 flex items-center gap-1.5 text-[11px] text-zinc-500">
            <MapPin className="h-3 w-3 shrink-0" />
            Provjerava GPS (Menza puna težina, Dom meka težina).
          </p>
        </div>
      )}
    </section>
  );
}
