"use client";

import { useState } from "react";
import { QUEUE_STAGES, type QueueStage } from "@/lib/constants";

export interface HourlyCrowdPoint {
  hour: number;
  avgStage: number;
}

interface HourlyCrowdChartProps {
  points: HourlyCrowdPoint[];
  currentHour: number | null;
}

function stageToneColor(avgStage: number): string {
  const rounded = Math.max(0, Math.min(3, Math.round(avgStage))) as QueueStage;
  const tone = QUEUE_STAGES[rounded].tone;
  if (tone === "green") return "var(--q-low)";
  if (tone === "lime") return "var(--q-lime)";
  if (tone === "amber") return "var(--q-med)";
  return "var(--q-red)";
}

function describeStage(avgStage: number): { label: string; wait: string } {
  const rounded = Math.max(0, Math.min(3, Math.round(avgStage))) as QueueStage;
  const meta = QUEUE_STAGES[rounded];
  return { label: meta.label, wait: meta.waitText };
}

export function HourlyCrowdChart({
  points,
  currentHour,
}: HourlyCrowdChartProps) {
  const [selectedHour, setSelectedHour] = useState<number | null>(null);

  if (points.length === 0) return null;

  const activeHour =
    selectedHour ??
    (currentHour !== null && points.some((p) => p.hour === currentHour)
      ? currentHour
      : null);

  const activePoint =
    activeHour !== null ? points.find((p) => p.hour === activeHour) ?? null : null;
  const activeMeta = activePoint ? describeStage(activePoint.avgStage) : null;

  return (
    <section
      aria-label="Tipična gužva danas po satima"
      className="hairline-section"
    >
      <div className="mb-2.5 flex items-baseline justify-between gap-2">
        <h2 className="font-display text-sm font-bold text-[var(--fg)]">
          Tipična gužva danas
        </h2>
        <span className="truncate font-mono-num text-[11px] text-[var(--fg-subtle)]">
          {activePoint && activeMeta
            ? `${String(activePoint.hour).padStart(2, "0")}:00 · ${activeMeta.label} (${activeMeta.wait})`
            : "Red 1 · po satima"}
        </span>
      </div>

      <div className="grid items-end gap-1" style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}>
        {points.map((p) => {
          const isNow = currentHour === p.hour;
          const isSelected = activeHour === p.hour;
          const pct = Math.max(12, Math.min(100, Math.round((p.avgStage / 3) * 100)));
          const color = stageToneColor(p.avgStage);
          const showLabel =
            p.hour === points[0].hour ||
            p.hour === points[points.length - 1].hour ||
            p.hour % 2 === 0 ||
            isNow;

          return (
            <button
              key={p.hour}
              type="button"
              onClick={() =>
                setSelectedHour((prev) => (prev === p.hour ? null : p.hour))
              }
              aria-label={`${String(p.hour).padStart(2, "0")}:00 — ${describeStage(p.avgStage).label}`}
              className="group flex flex-col items-center gap-1.5 focus:outline-none"
            >
              <div className="flex h-12 w-full items-end justify-center">
                <span
                  className={`w-full max-w-[14px] rounded-t-sm transition-all ${
                    isSelected
                      ? "opacity-100"
                      : isNow
                        ? "opacity-90"
                        : "opacity-40 group-hover:opacity-75"
                  }`}
                  style={{
                    height: `${pct}%`,
                    backgroundColor: color,
                  }}
                />
              </div>
              <span
                className={`font-mono-num text-[10px] leading-none ${
                  isNow
                    ? "font-bold text-[var(--fg)]"
                    : isSelected
                      ? "text-[var(--brand-fg)]"
                      : "text-[var(--fg-subtle)]"
                }`}
              >
                {showLabel ? String(p.hour).padStart(2, "0") : "\u00A0"}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
