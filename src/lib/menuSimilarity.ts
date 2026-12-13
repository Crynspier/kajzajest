import type { MealPeriod } from "./constants";

export interface MenuSnapshotDish {
  dish_id: string;
  name: string;
  category: string;
  menu_group: string | null;
}

export interface MenuDayPeriodSnapshot {
  menu_date: string; // YYYY-MM-DD
  meal_period: Exclude<MealPeriod, "all_day" | "orders">;
  dishes: MenuSnapshotDish[];
}

export interface MenuDiffSwap {
  kind: "swap";
  group: string | null;
  oldName: string;
  newName: string;
}

export interface MenuDiffSingle {
  kind: "added" | "removed";
  group: string | null;
  name: string;
}

export type MenuDiffItem = MenuDiffSwap | MenuDiffSingle;

export interface MenuSimilarityMatch {
  menu_date: string;
  meal_period: Exclude<MealPeriod, "all_day" | "orders">;
  matchedDate: string; // YYYY-MM-DD
  daysAgo: number;
  similarityPct: number; // 0..100
  mainSimilarityPct: number; // 0..100
  isSuspectedCopyPaste: boolean;
  identicalCount: number;
  diff: MenuDiffItem[];
}

const MIN_DISHES_FOR_COMPARE = 5;
const REPEAT_MIN_OVERALL_PCT = 70;
const REPEAT_MIN_MAIN_PCT = 65;
const COPY_PASTE_MIN_OVERALL_PCT = 75;
const COPY_PASTE_MIN_MAIN_PCT = 70;

function normalizeForFuzzy(name: string): string {
  return name
    .toLowerCase()
    .replaceAll("č", "c")
    .replaceAll("ć", "c")
    .replaceAll("ž", "z")
    .replaceAll("š", "s")
    .replaceAll("đ", "d")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

/**
 * Returns 0..1 normalized Levenshtein similarity between two dish names
 * so trivial SCVZ typos (e.g. "PiIeći file" vs "Pileći file", "Pohana tikvica" vs "Pohane tikvice")
 * don't hide an obvious copy-paste or repeat menu.
 */
export function dishNameSimilarity(a: string, b: string): number {
  const na = normalizeForFuzzy(a);
  const nb = normalizeForFuzzy(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const maxLen = Math.max(na.length, nb.length);
  if (maxLen < 5) return 0;
  return 1 - levenshtein(na, nb) / maxLen;
}

function daysBetweenIso(earlierIso: string, laterIso: string): number {
  const [y1, m1, d1] = earlierIso.split("-").map(Number);
  const [y2, m2, d2] = laterIso.split("-").map(Number);
  const t1 = Date.UTC(y1, (m1 || 1) - 1, d1 || 1);
  const t2 = Date.UTC(y2, (m2 || 1) - 1, d2 || 1);
  return Math.round((t2 - t1) / 86_400_000);
}

function primaryGroup(group: string | null): string | null {
  if (!group) return null;
  const first = group.split("·")[0]?.trim();
  return first || null;
}

/**
 * Compares two menu snapshots for the same meal period and builds a high-confidence
 * similarity score plus human-readable paired diffs (old -> current).
 */
export function compareMenuSnapshots(
  past: MenuDayPeriodSnapshot,
  current: MenuDayPeriodSnapshot
): MenuSimilarityMatch | null {
  if (
    past.dishes.length < MIN_DISHES_FOR_COMPARE ||
    current.dishes.length < MIN_DISHES_FOR_COMPARE
  ) {
    return null;
  }

  const daysAgo = daysBetweenIso(past.menu_date, current.menu_date);
  if (daysAgo <= 0) return null;

  const matchedPastIdx = new Set<number>();
  const matchedCurrIdx = new Set<number>();
  let matchedWeight = 0;
  let identicalCount = 0;
  const typoSwaps: MenuDiffSwap[] = [];

  // 1. Exact dish_id matches
  const pastByDishId = new Map<string, number>();
  past.dishes.forEach((d, idx) => {
    if (!pastByDishId.has(d.dish_id)) pastByDishId.set(d.dish_id, idx);
  });

  current.dishes.forEach((currDish, cIdx) => {
    const pIdx = pastByDishId.get(currDish.dish_id);
    if (pIdx !== undefined && !matchedPastIdx.has(pIdx)) {
      matchedPastIdx.add(pIdx);
      matchedCurrIdx.add(cIdx);
      matchedWeight += 1;
      identicalCount += 1;
    }
  });

  // 2. Near-exact typo/plural matches (e.g. "PiIeći" vs "Pileći", "tikvica" vs "tikvice")
  current.dishes.forEach((currDish, cIdx) => {
    if (matchedCurrIdx.has(cIdx)) return;
    let bestIdx = -1;
    let bestSim = 0;
    past.dishes.forEach((pastDish, pIdx) => {
      if (matchedPastIdx.has(pIdx)) return;
      if (pastDish.category !== currDish.category) return;
      const sim = dishNameSimilarity(pastDish.name, currDish.name);
      if (sim >= 0.85 && sim > bestSim) {
        bestSim = sim;
        bestIdx = pIdx;
      }
    });
    if (bestIdx !== -1) {
      matchedPastIdx.add(bestIdx);
      matchedCurrIdx.add(cIdx);
      matchedWeight += 0.95;
      identicalCount += 1;
      const oldDish = past.dishes[bestIdx];
      if (oldDish.name.trim() !== currDish.name.trim()) {
        typoSwaps.push({
          kind: "swap",
          group: primaryGroup(currDish.menu_group ?? oldDish.menu_group),
          oldName: oldDish.name,
          newName: currDish.name,
        });
      }
    }
  });

  const unionSize =
    past.dishes.length + current.dishes.length - matchedCurrIdx.size;
  const similarityPct = Math.round((matchedWeight / Math.max(1, unionSize)) * 100);

  // Main-dish specific overlap (prevents false positives from shared soups/salads)
  const pastMains = past.dishes
    .map((d, i) => ({ d, i }))
    .filter((x) => x.d.category === "main");
  const currMains = current.dishes
    .map((d, i) => ({ d, i }))
    .filter((x) => x.d.category === "main");

  let mainSimilarityPct = similarityPct;
  if (pastMains.length > 0 && currMains.length > 0) {
    const matchedMainCount = currMains.filter((x) => matchedCurrIdx.has(x.i)).length;
    const mainUnion = pastMains.length + currMains.length - matchedMainCount;
    mainSimilarityPct = Math.round((matchedMainCount / Math.max(1, mainUnion)) * 100);
  }

  const isConsecutive = daysAgo === 1;
  const meetsCopyPaste =
    isConsecutive &&
    similarityPct >= COPY_PASTE_MIN_OVERALL_PCT &&
    mainSimilarityPct >= COPY_PASTE_MIN_MAIN_PCT;
  const meetsRepeat =
    !isConsecutive &&
    similarityPct >= REPEAT_MIN_OVERALL_PCT &&
    mainSimilarityPct >= REPEAT_MIN_MAIN_PCT;

  if (!meetsCopyPaste && !meetsRepeat) return null;

  // 3. Pair up remaining differing dishes by (menu_group, category), then category alone
  const remPast = past.dishes.filter((_, i) => !matchedPastIdx.has(i));
  const remCurr = current.dishes.filter((_, i) => !matchedCurrIdx.has(i));

  const usedPast = new Set<number>();
  const usedCurr = new Set<number>();
  const diff: MenuDiffItem[] = [...typoSwaps];

  // Pass A: exact group + category swap
  remCurr.forEach((cDish, cIdx) => {
    const cGrp = primaryGroup(cDish.menu_group);
    const pIdx = remPast.findIndex(
      (pDish, idx) =>
        !usedPast.has(idx) &&
        pDish.category === cDish.category &&
        primaryGroup(pDish.menu_group) === cGrp
    );
    if (pIdx !== -1) {
      usedPast.add(pIdx);
      usedCurr.add(cIdx);
      diff.push({
        kind: "swap",
        group: cGrp,
        oldName: remPast[pIdx].name,
        newName: cDish.name,
      });
    }
  });

  // Pass B: same category swap across groups
  remCurr.forEach((cDish, cIdx) => {
    if (usedCurr.has(cIdx)) return;
    const pIdx = remPast.findIndex(
      (pDish, idx) => !usedPast.has(idx) && pDish.category === cDish.category
    );
    if (pIdx !== -1) {
      usedPast.add(pIdx);
      usedCurr.add(cIdx);
      diff.push({
        kind: "swap",
        group: primaryGroup(cDish.menu_group ?? remPast[pIdx].menu_group),
        oldName: remPast[pIdx].name,
        newName: cDish.name,
      });
    }
  });

  // Pass C: unmatched pure removals and additions
  remPast.forEach((pDish, idx) => {
    if (!usedPast.has(idx)) {
      diff.push({
        kind: "removed",
        group: primaryGroup(pDish.menu_group),
        name: pDish.name,
      });
    }
  });
  remCurr.forEach((cDish, idx) => {
    if (!usedCurr.has(idx)) {
      diff.push({
        kind: "added",
        group: primaryGroup(cDish.menu_group),
        name: cDish.name,
      });
    }
  });

  return {
    menu_date: current.menu_date,
    meal_period: current.meal_period,
    matchedDate: past.menu_date,
    daysAgo,
    similarityPct,
    mainSimilarityPct,
    isSuspectedCopyPaste: meetsCopyPaste,
    identicalCount,
    diff,
  };
}

/**
 * For each target (date, meal_period) in the visible week, finds the best high-confidence
 * earlier menu match from historical official menus (prioritizing consecutive-day copy-paste
 * warnings, otherwise the most recent strong repeat).
 */
export function findMenuSimilarities(
  allHistoricalSnapshots: MenuDayPeriodSnapshot[],
  targetDates: Set<string>
): MenuSimilarityMatch[] {
  const byMeal = new Map<string, MenuDayPeriodSnapshot[]>();
  for (const snap of allHistoricalSnapshots) {
    const arr = byMeal.get(snap.meal_period) ?? [];
    arr.push(snap);
    byMeal.set(snap.meal_period, arr);
  }

  const results: MenuSimilarityMatch[] = [];

  for (const [, snaps] of byMeal) {
    // Sort chronological ascending
    snaps.sort((a, b) => a.menu_date.localeCompare(b.menu_date));

    for (let i = 0; i < snaps.length; i += 1) {
      const curr = snaps[i];
      if (!targetDates.has(curr.menu_date)) continue;

      let bestMatch: MenuSimilarityMatch | null = null;

      // Walk backwards from most recent previous day to oldest
      for (let j = i - 1; j >= 0; j -= 1) {
        const candidate = compareMenuSnapshots(snaps[j], curr);
        if (!candidate) continue;

        // Consecutive-day copy-paste alert immediately wins
        if (candidate.isSuspectedCopyPaste) {
          bestMatch = candidate;
          break;
        }

        // Otherwise pick the most recent repeat (first valid match walking backwards),
        // unless an older match is dramatically stronger (e.g. >= 15 points higher)
        if (
          !bestMatch ||
          candidate.similarityPct >= bestMatch.similarityPct + 15
        ) {
          bestMatch = candidate;
        }
      }

      if (bestMatch) {
        results.push(bestMatch);
      }
    }
  }

  return results;
}
