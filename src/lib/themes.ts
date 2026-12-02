export type AccentPresetKey =
  | "zelena"
  | "kobalt"
  | "koralj"
  | "jantar"
  | "lavanda"
  | "monokrom"
  | "custom";

export type SurfaceToneKey = "obsidian" | "slate" | "graphite";

export interface ThemePreferences {
  accentKey: AccentPresetKey;
  customHex: string;
  surfaceTone: SurfaceToneKey;
}

export const ACCENT_PRESETS: Array<{
  key: Exclude<AccentPresetKey, "custom">;
  label: string;
  hex: string;
  fgHex: string;
  solidTextHex: string;
}> = [
  // Exact deep green from the Studentski restoran Varaždin apple emblem (#2F7D52)
  { key: "zelena", label: "Zelena", hex: "#2F7D52", fgHex: "#6EE7A8", solidTextHex: "#FFFFFF" },
  { key: "kobalt", label: "Kobalt", hex: "#3B82F6", fgHex: "#93C5FD", solidTextHex: "#FFFFFF" },
  { key: "koralj", label: "Koralj", hex: "#E11D48", fgHex: "#FDA4AF", solidTextHex: "#FFFFFF" },
  { key: "jantar", label: "Jantar", hex: "#D97706", fgHex: "#FCD34D", solidTextHex: "#09090B" },
  { key: "lavanda", label: "Lavanda", hex: "#8B5CF6", fgHex: "#C4B5FD", solidTextHex: "#FFFFFF" },
  { key: "monokrom", label: "Monokrom", hex: "#E4E4E7", fgHex: "#FAFAFA", solidTextHex: "#09090B" },
];

export const SURFACE_TONES: Record<
  SurfaceToneKey,
  { label: string; bg: string; surface: string; raised: string }
> = {
  obsidian: {
    label: "Obsidian",
    bg: "#09090B",
    surface: "#111114",
    raised: "#18181C",
  },
  slate: {
    label: "Noćna plava",
    bg: "#080C14",
    surface: "#0F1624",
    raised: "#162033",
  },
  graphite: {
    label: "Topli grafit",
    bg: "#100F10",
    surface: "#181718",
    raised: "#212022",
  },
};

export const DEFAULT_THEME_PREFS: ThemePreferences = {
  accentKey: "zelena",
  customHex: "#2F7D52",
  surfaceTone: "obsidian",
};

const STORAGE_KEY = "kajzajest_theme_v1";

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function lightenHex(hex: string, amount = 0.35): string {
  const [r, g, b] = hexToRgb(hex);
  const lr = Math.round(r + (255 - r) * amount);
  const lg = Math.round(g + (255 - g) * amount);
  const lb = Math.round(b + (255 - b) * amount);
  return `rgb(${lr}, ${lg}, ${lb})`;
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function loadThemePrefs(): ThemePreferences {
  if (typeof window === "undefined") return DEFAULT_THEME_PREFS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_PREFS;
    const parsed = JSON.parse(raw) as Partial<ThemePreferences>;
    const validKeys = new Set<string>([
      ...ACCENT_PRESETS.map((p) => p.key),
      "custom",
    ]);
    return {
      accentKey:
        parsed.accentKey && validKeys.has(parsed.accentKey)
          ? parsed.accentKey
          : "zelena",
      customHex: parsed.customHex ?? "#2F7D52",
      surfaceTone:
        parsed.surfaceTone && parsed.surfaceTone in SURFACE_TONES
          ? parsed.surfaceTone
          : "obsidian",
    };
  } catch {
    return DEFAULT_THEME_PREFS;
  }
}

export function saveAndApplyThemePrefs(prefs: ThemePreferences) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }

  const root = document.documentElement;
  const surface = SURFACE_TONES[prefs.surfaceTone] ?? SURFACE_TONES.obsidian;
  root.style.setProperty("--bg", surface.bg);
  root.style.setProperty("--surface", surface.surface);
  root.style.setProperty("--surface-raised", surface.raised);

  const preset =
    prefs.accentKey !== "custom"
      ? ACCENT_PRESETS.find((p) => p.key === prefs.accentKey)
      : null;

  const baseHex = preset ? preset.hex : prefs.customHex || "#3F8F5C";
  const [r, g, b] = hexToRgb(baseHex);
  const fgHex = preset ? preset.fgHex : lightenHex(baseHex, 0.42);
  const solidTextHex = preset
    ? preset.solidTextHex
    : luminance(baseHex) > 0.58
      ? "#09090B"
      : "#FFFFFF";

  root.style.setProperty("--brand", baseHex);
  root.style.setProperty("--brand-fg", fgHex);
  root.style.setProperty("--brand-soft", `rgba(${r}, ${g}, ${b}, 0.16)`);
  root.style.setProperty("--brand-border", `rgba(${r}, ${g}, ${b}, 0.38)`);
  root.style.setProperty("--brand-solid-fg", solidTextHex);
}
