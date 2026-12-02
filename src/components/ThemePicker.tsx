"use client";

import { Palette } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import {
  ACCENT_PRESETS,
  SURFACE_TONES,
  type SurfaceToneKey,
} from "@/lib/themes";

export function ThemePicker({ compact = false }: { compact?: boolean }) {
  const { themePrefs, updateThemePrefs } = useApp();

  return (
    <div className={compact ? "space-y-3" : "surface-card space-y-3.5 p-4"}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Palette className="h-4 w-4 accent-text" />
          <h2 className="text-sm font-semibold text-white">Boje i tema</h2>
        </div>
        <span className="text-[11px] text-zinc-500">Semafor gužve ostaje semantički</span>
      </div>

      {/* Accent presets + custom hex color picker */}
      <div className="space-y-1.5">
        <p className="text-xs text-zinc-400">Akcentna boja</p>
        <div className="flex flex-wrap items-center gap-2">
          {ACCENT_PRESETS.map((preset) => {
            const active = themePrefs.accentKey === preset.key;
            return (
              <button
                key={preset.key}
                type="button"
                onClick={() =>
                  updateThemePrefs({ ...themePrefs, accentKey: preset.key })
                }
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? "border-white/30 bg-white/10 text-white"
                    : "border-white/10 bg-[#0D0D10] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <span
                  className="h-3 w-3 rounded-full border border-white/20"
                  style={{ backgroundColor: preset.hex }}
                />
                {preset.label}
              </button>
            );
          })}

          {/* Custom hex color swatch */}
          <label
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
              themePrefs.accentKey === "custom"
                ? "border-white/30 bg-white/10 text-white"
                : "border-white/10 bg-[#0D0D10] text-zinc-400 hover:text-zinc-200"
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
              className="h-3.5 w-3.5 cursor-pointer rounded border-0 bg-transparent p-0"
              aria-label="Odaberi vlastitu boju"
            />
            Vlastita
          </label>
        </div>
      </div>

      {/* Surface background tone */}
      <div className="space-y-1.5">
        <p className="text-xs text-zinc-400">Podloga (dark varijacija)</p>
        <div className="grid grid-cols-3 gap-1.5">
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
                className={`flex items-center justify-center gap-2 rounded-xl border py-2 text-xs font-medium transition ${
                  active
                    ? "accent-pill"
                    : "border-white/10 bg-[#0D0D10] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <span
                  className="h-3 w-3 rounded-full border border-white/25"
                  style={{ backgroundColor: tone.surface }}
                />
                {tone.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
