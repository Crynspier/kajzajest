"use client";

import { useState } from "react";
import { type LineStatePayload, useApp } from "@/components/AppProvider";
import { BottomSheet } from "@/components/BottomSheet";
import { IconCheck, IconPin } from "@/components/Icons";
import {
  LINE_2_MODES,
  type Line2Mode,
  type LineCode,
  QUEUE_STAGES,
  type QueueStage,
} from "@/lib/constants";

function formatCompactAgo(iso: string | null): string {
  if (!iso) return "Procjena";
  const diffMin = Math.max(
    0,
    Math.floor((Date.now() - new Date(iso).getTime()) / 60_000)
  );
  if (diffMin === 0) return "sad";
  return `${diffMin} min`;
}

const TONE_COLOR = {
  green: "var(--q-low)",
  lime: "var(--q-lime)",
  amber: "var(--q-med)",
  red: "var(--q-red)",
} as const;

interface CrowdCardProps {
  lineCode: LineCode;
  state: LineStatePayload | null;
}

export function CrowdCard({ lineCode, state }: CrowdCardProps) {
  const {
    live,
    getGpsPosition,
    getTurnstileToken,
    ensureAuthSession,
    refreshLive,
    toast,
  } = useApp();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedMode, setSelectedMode] = useState<Line2Mode>(
    state?.line_2_mode ?? "orders"
  );

  const schedule = live.schedule;
  const isMenzaClosed = Boolean(schedule && !schedule.isOpen);
  const isLine2 = lineCode === "line_2";
  const stage = (state?.current_stage ?? (isLine2 ? 0 : 1)) as QueueStage;
  const stageMeta = QUEUE_STAGES[stage];
  const color = TONE_COLOR[stageMeta.tone];
  const line2Mode = state?.line_2_mode ?? "closed";
  const isClosedLine = isMenzaClosed || (isLine2 && line2Mode === "closed");

  function openSheet() {
    if (isMenzaClosed) return;
    setSelectedMode(
      line2Mode === "closed" && isLine2 ? "orders" : line2Mode
    );
    setSheetOpen(true);
  }

  async function submitReport(nextStage: QueueStage, modeOverride?: Line2Mode) {
    if (submitting) return;
    setSubmitting(true);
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
      toast(data.message ?? "Stanje reda ažurirano.", "success");
      setSheetOpen(false);
      await refreshLive();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "GPS provjera nije uspjela.",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  }

  const lineSub = isLine2
    ? line2Mode === "orders"
      ? "Narudžbe"
      : line2Mode === "both_open"
        ? "Oba reda"
        : "Druga"
    : "Glavna";

  const reports = state?.recent_report_count ?? 0;
  const freshness = state?.is_live
    ? `${formatCompactAgo(state.last_report_at)}${reports > 0 ? ` · ${reports}×` : ""}`
    : "Procjena";

  return (
    <>
      <button
        type="button"
        onClick={openSheet}
        disabled={isMenzaClosed}
        className="pressable group flex min-h-[120px] flex-col justify-between gap-2.5 p-4 text-left hover:bg-[var(--surface-raised)] disabled:cursor-default disabled:hover:bg-transparent"
      >
        <div className="flex w-full items-baseline justify-between gap-2">
          <span className="font-display text-[13px] font-bold text-[var(--fg)]">
            {isLine2 ? "Red 2" : "Red 1"}
          </span>
          <span className="font-mono-num text-[10px] text-[var(--fg-subtle)]">
            {lineSub}
          </span>
        </div>

        {isClosedLine ? (
          <div className="space-y-1 py-1">
            <p className="font-display text-xl font-bold leading-none text-[var(--fg-muted)]">
              Zatvoreno
            </p>
            <p className="text-xs leading-snug text-[var(--fg-subtle)]">
              Radi samo glavni red
            </p>
          </div>
        ) : (
          <div className="space-y-1.5">
            <p
              className="font-display text-2xl font-bold leading-none tracking-tight tabular"
              style={{ color }}
            >
              {stageMeta.waitText}
            </p>
            <p className="truncate text-xs text-[var(--fg-muted)]">
              {stageMeta.label}
            </p>
            <div
              className="grid grid-cols-4 gap-1 pt-0.5"
              aria-label={`Razina gužve ${stage + 1} od 4`}
            >
              {[0, 1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  className="h-1 rounded-sm transition-colors"
                  style={{
                    backgroundColor:
                      idx <= stage ? color : "var(--border-strong)",
                  }}
                />
              ))}
            </div>
          </div>
        )}

        <div className="flex w-full items-center justify-between gap-2 pt-0.5 font-mono-num text-[10px]">
          <span className="truncate text-[var(--fg-subtle)]">
            {isClosedLine ? "Otvorio se?" : freshness}
          </span>
          <span className="shrink-0 text-[var(--brand-fg)] group-hover:underline">
            Prijavi ›
          </span>
        </div>
      </button>

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={isLine2 ? "Prijavi stanje · Red 2" : "Prijavi stanje · Red 1"}
        subtitle="Jedan dodir odmah ažurira procjenu za ostale studente."
      >
        <div className="space-y-4">
          {isLine2 && (
            <div className="space-y-1.5">
              <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                Način rada druge linije
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {(["closed", "orders", "both_open"] as Line2Mode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setSelectedMode(mode);
                      if (mode === "closed") {
                        submitReport(0, "closed");
                      }
                    }}
                    className={`rounded-xl border px-2 py-2 text-center text-xs font-medium transition disabled:opacity-50 ${
                      selectedMode === mode
                        ? "accent-pill"
                        : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                    }`}
                  >
                    {LINE_2_MODES[mode].label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!isClosedLine && state?.is_live && (!isLine2 || selectedMode === line2Mode) && (
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
              <span className="text-xs text-[var(--fg-muted)]">
                Trenutno: <strong className="text-[var(--fg)]">{stageMeta.waitText}</strong>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => submitReport(stage, isLine2 ? line2Mode : undefined)}
                  className="accent-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium disabled:opacity-50"
                >
                  <IconCheck className="h-3 w-3" />
                  Točno
                </button>
                {stage > 0 && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() =>
                      submitReport((stage - 1) as QueueStage, isLine2 ? line2Mode : undefined)
                    }
                    className="rounded-full border border-[var(--border-strong)] px-2.5 py-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)] disabled:opacity-50"
                  >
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
                    className="rounded-full border border-[var(--border-strong)] px-2.5 py-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)] disabled:opacity-50"
                  >
                    Dulji
                  </button>
                )}
              </div>
            </div>
          )}

          {(!isLine2 || selectedMode !== "closed") && (
            <div className="space-y-1.5">
              <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                Dokle je red?
              </p>
              <div className="space-y-1.5">
                {([0, 1, 2, 3] as QueueStage[]).map((s) => {
                  const m = QUEUE_STAGES[s];
                  const c = TONE_COLOR[m.tone];
                  return (
                    <button
                      key={s}
                      type="button"
                      disabled={submitting}
                      onClick={() => submitReport(s)}
                      className="flex w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3 text-left transition hover:border-[var(--brand-border)] hover:bg-[var(--surface-raised)] disabled:opacity-50"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: c }}
                        />
                        <span className="text-sm font-medium text-[var(--fg)]">
                          {m.label}
                        </span>
                      </span>
                      <span className="font-mono-num text-xs text-[var(--fg-muted)]">
                        {m.waitText}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <p className="flex items-center gap-1.5 text-[11px] text-[var(--fg-subtle)]">
            <IconPin className="h-3.5 w-3.5 shrink-0" />
            GPS potvrda: puna težina u menzi, meka u krugu doma.
          </p>
        </div>
      </BottomSheet>
    </>
  );
}
