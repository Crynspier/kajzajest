import { slugifyDishName } from "./algorithms";

export const RESERVED_HANDLES = new Set([
  "admin",
  "administrator",
  "moderator",
  "mod",
  "scvz",
  "menza",
  "kajzajest",
  "system",
  "support",
  "root",
  "api",
]);

/**
 * Strips invisible Unicode control/bidi/zero-width characters and combining-mark
 * floods (Zalgo) while preserving normal Croatian diacritics (č, ć, ž, š, đ) via NFC.
 */
export function sanitizeUserText(raw: string, maxLen: number): string {
  return raw
    .replace(/[\p{Mn}\p{Me}]{2,}/gu, "")
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Cf}\p{Mn}\p{Me}]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

/**
 * Validates that a user-submitted custom dish name contains real letters/digits
 * and generates a non-trivial slug (blocks symbol-only inputs like "!!!").
 */
export function isValidDishName(cleaned: string): boolean {
  if (cleaned.length < 2 || cleaned.length > 64) return false;
  const alnumMatches = cleaned.match(/[\p{L}\p{N}]/gu);
  if (!alnumMatches || alnumMatches.length < 2) return false;
  return slugifyDishName(cleaned).length >= 2;
}

/**
 * Prevents open redirects via protocol-relative URLs (e.g. "//evil.com") or backslashes.
 */
export function sanitizeSafeRedirectPath(
  next: string | null | undefined,
  fallback = "/profil"
): string {
  if (!next) return fallback;
  const trimmed = next.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\p{Cc}]/u.test(trimmed)
  ) {
    return fallback;
  }
  try {
    const base = "https://kajzajest.local";
    const resolved = new URL(trimmed, base);
    if (resolved.origin !== base) return fallback;
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
}
