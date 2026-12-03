export type AccentPresetKey =
  | "zelena"
  | "kobalt"
  | "koralj"
  | "jantar"
  | "lavanda"
  | "monokrom"
  | "custom";

export type SurfaceToneKey = "charcoal" | "paper" | "slate" | "graphite";

export interface ThemePreferences {
  accentKey: AccentPresetKey;
  customHex: string;
  surfaceTone: SurfaceToneKey;
}

export const ACCENT_PRESETS: Array<{
  key: Exclude<AccentPresetKey, "custom">;
  label: string;
  hex: string;
  darkFgHex: string;
  lightFgHex: string;
  solidTextHex: string;
}> = [
  // Deep green inspired by Studentski restoran Varaždin emblem
  {
    key: "zelena",
    label: "Zelena",
    hex: "#2F7D52",
    darkFgHex: "#72E3A4",
    lightFgHex: "#195D38",
    solidTextHex: "#FFFFFF",
  },
  {
    key: "kobalt",
    label: "Kobalt",
    hex: "#3B82F6",
    darkFgHex: "#93C5FD",
    lightFgHex: "#1D4ED8",
    solidTextHex: "#FFFFFF",
  },
  {
    key: "koralj",
    label: "Koralj",
    hex: "#D9464F",
    darkFgHex: "#FDA4AF",
    lightFgHex: "#B91C2B",
    solidTextHex: "#FFFFFF",
  },
  {
    key: "jantar",
    label: "Jantar",
    hex: "#D97706",
    darkFgHex: "#FCD34D",
    lightFgHex: "#9A4D04",
    solidTextHex: "#0E0E0D",
  },
  {
    key: "lavanda",
    label: "Lavanda",
    hex: "#8B5CF6",
    darkFgHex: "#C4B5FD",
    lightFgHex: "#6D28D9",
    solidTextHex: "#FFFFFF",
  },
  {
    key: "monokrom",
    label: "Monokrom",
    hex: "#D4CFC6",
    darkFgHex: "#F2EFE9",
    lightFgHex: "#171512",
    solidTextHex: "#0E0E0D",
  },
];

export interface SurfaceToneSpec {
  label: string;
  mode: "dark" | "light";
  bg: string;
  surface: string;
  raised: string;
  fg: string;
  fgMuted: string;
  fgSubtle: string;
  border: string;
  borderStrong: string;
  qLow: string;
  qLime: string;
  qMed: string;
  qRed: string;
}

export const SURFACE_TONES: Record<SurfaceToneKey, SurfaceToneSpec> = {
  charcoal: {
    label: "Topli ugljen",
    mode: "dark",
    bg: "#0E0E0D",
    surface: "#151412",
    raised: "#1C1B18",
    fg: "#F2EFE9",
    fgMuted: "#A09A90",
    fgSubtle: "#6E6960",
    border: "#272521",
    borderStrong: "#3A3630",
    qLow: "#4ADE80",
    qLime: "#A3E635",
    qMed: "#F59E0B",
    qRed: "#F87171",
  },
  paper: {
    label: "Dnevni papir",
    mode: "light",
    bg: "#F6F3EC",
    surface: "#EEE9DE",
    raised: "#E5DFD2",
    fg: "#171512",
    fgMuted: "#5B554B",
    fgSubtle: "#857E72",
    border: "#DCD5C6",
    borderStrong: "#C4BBA8",
    qLow: "#15803D",
    qLime: "#4D7C0F",
    qMed: "#B45309",
    qRed: "#B91C1C",
  },
  slate: {
    label: "Noćna plava",
    mode: "dark",
    bg: "#080C14",
    surface: "#0F1624",
    raised: "#162033",
    fg: "#EEF1F7",
    fgMuted: "#9BA7BE",
    fgSubtle: "#6C788F",
    border: "#1E293B",
    borderStrong: "#31415C",
    qLow: "#4ADE80",
    qLime: "#A3E635",
    qMed: "#F59E0B",
    qRed: "#F87171",
  },
  graphite: {
    label: "Tamni grafit",
    mode: "dark",
    bg: "#121213",
    surface: "#1A1A1C",
    raised: "#232326",
    fg: "#F4F4F5",
    fgMuted: "#A1A1AA",
    fgSubtle: "#71717A",
    border: "#27272A",
    borderStrong: "#3F3F46",
    qLow: "#4ADE80",
    qLime: "#A3E635",
    qMed: "#F59E0B",
    qRed: "#F87171",
  },
};

export const DEFAULT_THEME_PREFS: ThemePreferences = {
  accentKey: "zelena",
  customHex: "#2F7D52",
  surfaceTone: "charcoal",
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

function mixHex(hex: string, target: number, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const mr = Math.round(r + (target - r) * amount);
  const mg = Math.round(g + (target - g) * amount);
  const mb = Math.round(b + (target - b) * amount);
  return `rgb(${mr}, ${mg}, ${mb})`;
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
    const parsed = JSON.parse(raw) as Partial<
      Omit<ThemePreferences, "surfaceTone"> & { surfaceTone?: string }
    >;
    const validKeys = new Set<string>([
      ...ACCENT_PRESETS.map((p) => p.key),
      "custom",
    ]);
    // Migrate legacy "obsidian" stored tone to "charcoal"
    const rawTone = parsed.surfaceTone === "obsidian" ? "charcoal" : parsed.surfaceTone;
    const surfaceTone: SurfaceToneKey =
      rawTone && rawTone in SURFACE_TONES
        ? (rawTone as SurfaceToneKey)
        : "charcoal";

    return {
      accentKey:
        parsed.accentKey && validKeys.has(parsed.accentKey)
          ? parsed.accentKey
          : "zelena",
      customHex: parsed.customHex ?? "#2F7D52",
      surfaceTone,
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
  const surface = SURFACE_TONES[prefs.surfaceTone] ?? SURFACE_TONES.charcoal;
  const isLight = surface.mode === "light";

  root.dataset.theme = surface.mode;
  root.classList.toggle("dark", !isLight);
  root.classList.toggle("light", isLight);
  root.style.colorScheme = surface.mode;

  root.style.setProperty("--bg", surface.bg);
  root.style.setProperty("--surface", surface.surface);
  root.style.setProperty("--surface-raised", surface.raised);
  root.style.setProperty("--fg", surface.fg);
  root.style.setProperty("--fg-muted", surface.fgMuted);
  root.style.setProperty("--fg-subtle", surface.fgSubtle);
  root.style.setProperty("--border", surface.border);
  root.style.setProperty("--border-strong", surface.borderStrong);
  root.style.setProperty("--q-low", surface.qLow);
  root.style.setProperty("--q-lime", surface.qLime);
  root.style.setProperty("--q-med", surface.qMed);
  root.style.setProperty("--q-red", surface.qRed);

  const preset =
    prefs.accentKey !== "custom"
      ? ACCENT_PRESETS.find((p) => p.key === prefs.accentKey)
      : null;

  const baseHex = preset ? preset.hex : prefs.customHex || "#2F7D52";
  const [r, g, b] = hexToRgb(baseHex);

  const fgHex = preset
    ? isLight
      ? preset.lightFgHex
      : preset.darkFgHex
    : isLight
      ? mixHex(baseHex, 0, 0.25)
      : mixHex(baseHex, 255, 0.42);

  // On light mode, monochrome preset needs a dark fill so buttons stay readable
  const effectiveBrand =
    isLight && prefs.accentKey === "monokrom" ? "#171512" : baseHex;
  const solidTextHex =
    isLight && prefs.accentKey === "monokrom"
      ? "#F6F3EC"
      : preset
        ? preset.solidTextHex
        : luminance(baseHex) > 0.58
          ? "#0E0E0D"
          : "#FFFFFF";

  root.style.setProperty("--brand", effectiveBrand);
  root.style.setProperty("--brand-fg", fgHex);
  root.style.setProperty(
    "--brand-soft",
    isLight ? `rgba(${r}, ${g}, ${b}, 0.11)` : `rgba(${r}, ${g}, ${b}, 0.14)`
  );
  root.style.setProperty(
    "--brand-border",
    isLight ? `rgba(${r}, ${g}, ${b}, 0.30)` : `rgba(${r}, ${g}, ${b}, 0.38)`
  );
  root.style.setProperty("--brand-solid-fg", solidTextHex);

  // Keep mobile browser status bar in sync
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", surface.bg);
  }
}
