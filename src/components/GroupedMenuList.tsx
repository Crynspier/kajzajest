"use client";

import type { DailyMenuEntry } from "@/components/AppProvider";
import { DishRow } from "@/components/DishRow";
import type { MealConfirmPermission } from "@/lib/schedule";

const GROUP_ORDER: Record<string, number> = {
  "Meni 1": 1,
  "Meni 2": 2,
  "Meni 3": 3,
  Vege: 4,
  "Jela na narudžbu": 5,
  "Jela po narudžbi": 5,
  "Dodatno na liniji": 6,
};

const CATEGORY_ORDER: Record<string, number> = {
  soup: 1,
  main: 2,
  side: 3,
  salad: 4,
  extra: 5,
  dessert: 6,
  fruit: 7,
  bakery: 8,
  order_morning: 2,
  order_hot: 2,
};

function splitMenuGroups(raw: string | null | undefined): string[] {
  if (!raw || !raw.trim()) return ["Ostalo"];
  const parts = raw
    .split(/[·,]/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : ["Ostalo"];
}

interface GroupedMenuListProps {
  entries: DailyMenuEntry[];
  userRatings: Record<string, number>;
  userVotes: Record<string, "available" | "low" | "sold_out">;
  permission?: MealConfirmPermission;
  allowRating?: boolean;
}

/**
 * Groups dishes cleanly under Meni 1, Meni 2, Vege, Jela na narudžbu, etc.
 * Dishes belonging to multiple menus (e.g. "Meni 1 · Vege") appear in BOTH groups
 * while sharing the exact same underlying entry for ratings and votes.
 */
export function GroupedMenuList({
  entries,
  userRatings,
  userVotes,
  permission,
  allowRating = true,
}: GroupedMenuListProps) {
  const buckets = new Map<string, DailyMenuEntry[]>();

  for (const entry of entries) {
    const groups = splitMenuGroups(entry.menu_group);
    for (const g of groups) {
      const list = buckets.get(g) ?? [];
      if (!list.some((x) => x.id === entry.id)) {
        list.push(entry);
      }
      buckets.set(g, list);
    }
  }

  const orderedGroups = Array.from(buckets.entries())
    .sort(([a], [b]) => {
      const oa = GROUP_ORDER[a] ?? 50;
      const ob = GROUP_ORDER[b] ?? 50;
      if (oa !== ob) return oa - ob;
      return a.localeCompare(b, "hr");
    })
    .map(([group, items]) => ({
      group,
      items: [...items].sort((a, b) => {
        const ca = CATEGORY_ORDER[a.dish?.category ?? "main"] ?? 10;
        const cb = CATEGORY_ORDER[b.dish?.category ?? "main"] ?? 10;
        return ca - cb;
      }),
    }));

  // Single generic bucket (e.g. fallback "Ručak" or "Ostalo") → flat hairline list
  if (
    orderedGroups.length === 1 &&
    !GROUP_ORDER[orderedGroups[0].group]
  ) {
    return (
      <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
        {orderedGroups[0].items.map((entry) => (
          <DishRow
            key={entry.id}
            entry={entry}
            userRating={userRatings[entry.id]}
            userVote={userVotes[entry.id]}
            permission={permission}
            allowRating={allowRating}
            hideGroupTag
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {orderedGroups.map(({ group, items }) => (
        <div
          key={group}
          className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/55 px-3.5 py-2.5"
        >
          <div className="flex items-baseline justify-between border-b border-[var(--border)] pb-2">
            <h3 className="font-display text-sm font-bold text-[var(--fg)]">
              {group}
            </h3>
            <span className="font-mono-num text-[10px] text-[var(--fg-subtle)]">
              {items.length} {items.length === 1 ? "stavka" : items.length < 5 ? "stavke" : "stavki"}
            </span>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {items.map((entry) => (
              <DishRow
                key={`${group}-${entry.id}`}
                entry={entry}
                userRating={userRatings[entry.id]}
                userVote={userVotes[entry.id]}
                permission={permission}
                allowRating={allowRating}
                hideGroupTag
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
