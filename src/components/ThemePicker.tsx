"use client";

import { useApp } from "@/components/AppProvider";
import {
  ACCENT_PRESETS,
  SURFACE_TONES,
  type SurfaceToneKey,
} from "@/lib/themes";

export function ThemePicker() {
  const { themePrefs, updateThemePrefs } = useApp();

  return (
    <section className="hairline-section space-y-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-base font-bold text-[var(--fg)]">
          Izgled i boje
        </h2>
        <span className="font-mono-num text-[10px] text-[var(--fg-subtle)]">
          Boje gužve ostaju iste
        </span>
      </div>

      {/* Accent swatches in one clean balanced row */}
      <div className="space-y-2">
        <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
          Akcentna boja
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          {ACCENT_PRESETS.map((preset) => {
            const active = themePrefs.accentKey === preset.key;
            return (
              <button
                key={preset.key}
                type="button"
                title={preset.label}
                aria-label={preset.label}
                aria-pressed={active}
                onClick={() =>
                  updateThemePrefs({ ...themePrefs, accentKey: preset.key })
                }
                className={`flex h-7 w-7 items-center justify-center rounded-full transition ${
                  active
                    ? "ring-2 ring-[var(--fg)] ring-offset-2 ring-offset-[var(--bg)]"
                    : "border border-[var(--border-strong)] hover:scale-105"
                }`}
                style={{ backgroundColor: preset.hex }}
              />
            );
          })}

          <label
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono-num text-[11px] transition ${
              themePrefs.accentKey === "custom"
                ? "accent-pill"
                : "border-[var(--border-strong)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
            }`}
          >
            <input
              type="color"
              value={themePrefs.customHex}
              onChange={(e) =>
                updateThemePrefs({
                  ...themePrefs,
                  accentKey: "custom",
                  customHex: e.target.value,
                })
              }
              className="h-3.5 w-3.5 cursor-pointer rounded-full border-0 bg-transparent p-0"
              aria-label="Odaberi vlastitu boju"
            />
            <span>Vlastita</span>
          </label>
        </div>
      </div>

      {/* Surface tones (2x2 clean grid including Daylight Paper light mode) */}
      <div className="space-y-2">
        <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
          Pozadina
        </p>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(SURFACE_TONES) as SurfaceToneKey[]).map((key) => {
            const tone = SURFACE_TONES[key];
            const active = themePrefs.surfaceTone === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() =>
                  updateThemePrefs({ ...themePrefs, surfaceTone: key })
                }
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition ${
                  active
                    ? "accent-pill"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                }`}
              >
                <span
                  className="h-3.5 w-3.5 shrink-0 rounded-full border"
                  style={{
                    backgroundColor: tone.bg,
                    borderColor: tone.borderStrong,
                  }}
                />
                <span>{tone.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
