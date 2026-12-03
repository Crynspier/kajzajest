#!/usr/bin/env python3
"""
Menza VŽ Live — SCVZ Varaždin Daily Menu Scraper & Maintenance Job.

Targets: https://www.scvz.unizg.hr/jelovnik-varazdin/
Upserts official dishes into Supabase (`dish_catalog` & `daily_menu_entries`)
without overwriting user votes or ratings.

Usage:
  python scraper/scrape_scvz.py --dry-run
  python scraper/scrape_scvz.py
  python scraper/scrape_scvz.py --maintenance
"""

from __future__ import annotations

import argparse
import datetime as dt
import os
import re
import socket
import sys
from typing import Any
from zoneinfo import ZoneInfo

import requests
import urllib3.util.connection as urllib3_cn
from bs4 import BeautifulSoup

# Force IPv4: scvz.unizg.hr frequently stalls on IPv6 TLS handshakes
urllib3_cn.allowed_gai_family = lambda: socket.AF_INET

SCVZ_URL = "https://www.scvz.unizg.hr/jelovnik-varazdin/"
ZAGREB_TZ = ZoneInfo("Europe/Zagreb")

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (compatible; KajzajestBot/1.0; +https://github.com/kajzajest)"
    ),
    "Accept-Language": "hr-HR,hr;q=0.9,en;q=0.8",
}

DATE_PATTERN = re.compile(r"(\d{1,2})\.(\d{1,2})\.(\d{4})\.?")


def slugify_hr(text: str) -> str:
    s = text.strip().lower()
    for src, dst in [("č", "c"), ("ć", "c"), ("ž", "z"), ("š", "s"), ("đ", "d")]:
        s = s.replace(src, dst)
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:72]


def infer_category(dish_name: str, group_name: str) -> str:
    low = dish_name.lower()
    g = group_name.lower()
    if any(k in low for k in ["juha", "čorba", "corba", "krem juha"]):
        return "soup"
    if any(k in low for k in ["salata", "kupus", "zelje", "cikla", "krastav", "rajčic"]):
        return "salad"
    # Official meal desserts/sides (kompot, puding, jogurt) stay as 'extra' so they NEVER pollute Pult (Kolači) catalog
    if any(k in low for k in ["kompot", "puding", "jogurt", "voćni jogurt"]):
        return "extra"
    if any(k in low for k in ["kolač", "torta", "štrudl", "palačink", "desert", "voće", "jabuka", "banana", "naranča"]):
        if any(k in low for k in ["jabuka", "banana", "naranča", "voće"]):
            return "fruit"
        return "dessert"
    if any(k in g for k in ["prilog", "prilozi"]) or any(
        k in low
        for k in [
            "pire",
            "riža",
            "pomfrit",
            "pommes",
            "tjestenina",
            "mlinci",
            "krumpir",
            "palenta",
            "njoki",
            "blitva",
            "grašak",
            "mahune",
            "povrće",
            "žganci",
        ]
    ):
        # Avoid misclassifying main dishes that merely mention a side ("piletina s rižom")
        if not any(
            m in low
            for m in [
                "odrezak",
                "piletin",
                "svinj",
                "puret",
                "june",
                "gove",
                "riba",
                "oslić",
                "lignj",
                "ćevap",
                "pljeskav",
                "gulaš",
                "paprikaš",
                "sarma",
                "bolonjez",
                "lazanj",
                "pohani",
                "pečeni",
                "kotlet",
                "kobasic",
                "faširan",
                "musaka",
                "burger",
                "pizza",
                "mesom",
                "mljeven",
                "šampinjon",
                "brokul",
                "cvjetač",
            ]
        ):
            return "side"
    return "main"


def detect_group_header(line: str) -> str | None:
    clean = line.strip(" :–-•*").lower()
    m_num = re.match(r"^(?:meni\s*)?([1-5])\.?$", clean)
    if m_num:
        return f"Meni {m_num.group(1)}"
    if clean in ("vege", "vegetarijanski", "vegetarijanski meni", "vege meni"):
        return "Vege"
    if clean in ("jela na narudžbu", "jela po narudžbi", "na narudžbu", "po narudžbi", "narudžbe"):
        return "Jela na narudžbu"
    return None


def parse_croatian_date(raw: str) -> str | None:
    m = DATE_PATTERN.search(raw)
    if not m:
        return None
    day, month, year = int(m.group(1)), int(m.group(2)), int(m.group(3))
    try:
        return dt.date(year, month, day).isoformat()
    except ValueError:
        return None


def parse_paragraph_lines(text: str, default_group: str) -> list[tuple[str, str]]:
    """Split a menu block into clean (menu_group, dish_name) tuples, merging wrapped lines."""
    results: list[tuple[str, str]] = []
    active_group = default_group

    for raw_line in re.split(r"[\n\r;•]+", text):
        line = re.sub(r"\s+", " ", raw_line).strip(" \t-–—•*")
        if not line:
            continue

        grp = detect_group_header(line)
        if grp:
            active_group = grp
            continue

        if len(line) < 3:
            continue

        low = line.lower()
        if any(
            skip in low
            for skip in [
                "svaki meni sadrži kruh",
                "dobar tek",
                "alergen",
                "jelovnik može biti",
                "cijena",
            ]
        ):
            continue

        # Merge wrapped lowercase continuation lines (e.g. "Šampinjoni zapečeni" + "sa sirom")
        if line[0].islower() and results:
            prev_group, prev_name = results[-1]
            results[-1] = (prev_group, f"{prev_name} {line}"[:110])
            continue

        m_inline = re.match(
            r"^(meni\s*\d+|vegetarijanski\s*meni|vege|jela\s+(?:na|po)\s+narudžb[ui]|izbor)\s*[:\-–]\s*(.+)$",
            line,
            re.I,
        )
        if m_inline:
            active_group = detect_group_header(m_inline.group(1)) or m_inline.group(1).strip().title()
            line = m_inline.group(2).strip()

        results.append((active_group, line[:110]))

    return results


def parse_scvz_html(html: str) -> dict[str, list[dict[str, str]]]:
    """
    Returns { 'YYYY-MM-DD': [ { name, meal_period, menu_group, category } ] }.
    Supports SCVZ's `.choose-date` + `.jelovnik-content` structure with resilient fallbacks.
    """
    soup = BeautifulSoup(html, "html.parser")
    results: dict[str, list[dict[str, str]]] = {}

    # 1. Discover date tabs from `.choose-date a`
    date_links = soup.select(".choose-date a")
    content_blocks = soup.select(".jelovnik-content")

    # Fallback date from page header `<h1 class="date-title">...<span class="date">02.12.2026.</span>`
    header_date_el = soup.select_one("h1.date-title .date")
    fallback_date = (
        parse_croatian_date(header_date_el.get_text(" ", strip=True))
        if header_date_el
        else None
    ) or dt.datetime.now(ZAGREB_TZ).date().isoformat()

    paired_blocks: list[tuple[str, Any]] = []
    if date_links and content_blocks and len(date_links) == len(content_blocks):
        for link, block in zip(date_links, content_blocks):
            iso_date = parse_croatian_date(link.get_text(" ", strip=True)) or fallback_date
            paired_blocks.append((iso_date, block))
    elif content_blocks:
        for block in content_blocks:
            block_id_date = parse_croatian_date(block.get("id", "") + " " + block.get_text(" ", strip=True)[:80])
            paired_blocks.append((block_id_date or fallback_date, block))
    else:
        # Fallback if SCVZ changes wrapper classes
        col = soup.select_one(".page-post-content .col-md-9")
        if col and col.get_text(strip=True):
            paired_blocks.append((fallback_date, col))

    for iso_date, block in paired_blocks:
        current_meal = "lunch"
        current_group = "Službeni meni"
        day_dishes: list[dict[str, str]] = []
        seen_index: dict[tuple[str, str], int] = {}

        for el in block.find_all(["h2", "h3", "h4", "h5", "strong", "p", "li", "td"]):
            # Skip nested children already captured via parent <p>/<li>
            if el.name == "strong" and el.parent and el.parent.name in ("p", "li", "h3", "h4"):
                txt_strong = el.get_text(" ", strip=True).lower()
                if any(k in txt_strong for k in ["ručak", "rucak", "večera", "vecera", "doručak", "dorucak", "meni", "vegetarijan", "izbor", "prilog", "salat"]):
                    pass
                else:
                    continue

            txt = el.get_text("\n", strip=True)
            if not txt:
                continue
            low = txt.lower()

            # Detect meal period headers
            if el.name in ("h2", "h3", "h4", "strong") and len(txt) < 60:
                if "doručak" in low or "dorucak" in low:
                    current_meal = "breakfast"
                    current_group = "Doručak"
                    continue
                if "ručak" in low or "rucak" in low:
                    current_meal = "lunch"
                    current_group = "Ručak"
                    continue
                if "večera" in low or "vecera" in low:
                    current_meal = "dinner"
                    current_group = "Večera"
                    continue
                if any(
                    k in low
                    for k in [
                        "meni 1",
                        "meni 2",
                        "meni 3",
                        "vegetarijan",
                        "izbor",
                        "prilozi",
                        "salate",
                        "desert",
                    ]
                ):
                    current_group = txt.strip(" :")
                    continue

            if el.name in ("p", "li", "td"):
                for group_for_item, dish_name in parse_paragraph_lines(txt, current_group):
                    slug = slugify_hr(dish_name)
                    if not slug:
                        continue
                    key = (current_meal, slug)
                    if key in seen_index:
                        existing = day_dishes[seen_index[key]]
                        existing_groups = [
                            g.strip() for g in existing["menu_group"].split("·") if g.strip()
                        ]
                        if group_for_item and group_for_item not in existing_groups:
                            existing_groups.append(group_for_item)
                            existing["menu_group"] = " · ".join(existing_groups)
                        continue
                    seen_index[key] = len(day_dishes)
                    day_dishes.append(
                        {
                            "name": dish_name,
                            "slug": slug,
                            "meal_period": current_meal,
                            "menu_group": group_for_item,
                            "category": infer_category(dish_name, group_for_item),
                        }
                    )

        if day_dishes:
            results[iso_date] = day_dishes

    return results


class SupabaseRest:
    def __init__(self, url: str, service_key: str) -> None:
        self.base = url.rstrip("/") + "/rest/v1"
        self.headers = {
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
            "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates,return=representation",
        }

    def upsert(self, table: str, rows: list[dict[str, Any]], on_conflict: str) -> list[dict[str, Any]]:
        if not rows:
            return []
        resp = requests.post(
            f"{self.base}/{table}?on_conflict={on_conflict}",
            headers=self.headers,
            json=rows,
            timeout=20,
        )
        resp.raise_for_status()
        return resp.json() if resp.text else []

    def select(self, table: str, params: dict[str, str]) -> list[dict[str, Any]]:
        resp = requests.get(
            f"{self.base}/{table}",
            headers={k: v for k, v in self.headers.items() if k != "Prefer"},
            params=params,
            timeout=20,
        )
        resp.raise_for_status()
        return resp.json()

    def patch(self, table: str, params: dict[str, str], payload: dict[str, Any]) -> None:
        resp = requests.patch(
            f"{self.base}/{table}",
            headers=self.headers,
            params=params,
            json=payload,
            timeout=20,
        )
        resp.raise_for_status()


def compute_meal_discrepancies(
    existing_official: list[dict[str, Any]],
    incoming_dishes: list[dict[str, str]],
    slug_to_id: dict[str, str],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    """
    Compare already-stored official dishes for a date against freshly scraped SCVZ dishes.
    Returns (entries_to_insert, removed_entry_ids_and_names, change_log_rows).
    Only records discrepancies for meal periods that ALREADY had an official menu saved,
    and never marks removals if the newly scraped meal period is empty (protects against SCVZ outages).
    """
    existing_by_meal: dict[str, dict[str, dict[str, Any]]] = {}
    for row in existing_official:
        if row.get("was_removed_from_official"):
            continue
        existing_by_meal.setdefault(row["meal_period"], {})[row["dish_id"]] = row

    incoming_by_meal: dict[str, list[dict[str, str]]] = {}
    for d in incoming_dishes:
        incoming_by_meal.setdefault(d["meal_period"], []).append(d)

    now_iso = dt.datetime.now(ZAGREB_TZ).isoformat()
    to_insert: list[dict[str, Any]] = []
    removed_rows: list[dict[str, Any]] = []
    change_logs: list[dict[str, Any]] = []

    for meal_period, dishes in incoming_by_meal.items():
        prev_map = existing_by_meal.get(meal_period, {})
        had_prior_official = len(prev_map) > 0
        incoming_ids: set[str] = set()

        for d in dishes:
            dish_id = slug_to_id.get(d["slug"])
            if not dish_id:
                continue
            incoming_ids.add(dish_id)
            if dish_id in prev_map:
                continue

            entry = {
                "meal_period": meal_period,
                "dish_id": dish_id,
                "menu_group": d["menu_group"],
                "source": "official",
                "availability_status": "available",
                "confidence_score": 75,
                "was_removed_from_official": False,
                "official_changed_at": now_iso if had_prior_official else None,
            }
            to_insert.append(entry)

            if had_prior_official:
                change_logs.append(
                    {
                        "meal_period": meal_period,
                        "change_type": "added",
                        "dish_id": dish_id,
                        "dish_name": d["name"],
                        "detected_at": now_iso,
                    }
                )

        # Detect dishes removed from official SCVZ menu mid-week.
        # Guard against truncated/broken HTML scrapes wiping a populated meal period.
        min_safe_incoming = 1 if len(prev_map) <= 3 else max(2, len(prev_map) // 3)
        if had_prior_official and len(incoming_ids) >= min_safe_incoming:
            for prev_dish_id, prev_row in prev_map.items():
                if prev_dish_id not in incoming_ids:
                    removed_rows.append(prev_row)
                    dish_obj = prev_row.get("dish") or {}
                    change_logs.append(
                        {
                            "meal_period": meal_period,
                            "change_type": "removed",
                            "dish_id": prev_dish_id,
                            "dish_name": dish_obj.get("name") or "Uklonjeno jelo",
                            "detected_at": now_iso,
                        }
                    )

    return to_insert, removed_rows, change_logs


def sync_menus_to_supabase(
    sb: SupabaseRest, parsed_by_date: dict[str, list[dict[str, str]]]
) -> tuple[int, int]:
    total_entries = 0
    total_changes = 0
    now_iso = dt.datetime.now(ZAGREB_TZ).isoformat()

    for menu_date, dishes in parsed_by_date.items():
        catalog_rows = [
            {
                "slug": d["slug"],
                "name": d["name"],
                "category": d["category"],
                "is_order_item": False,
                "is_curated": True,
            }
            for d in dishes
        ]
        dedup_catalog = list({r["slug"]: r for r in catalog_rows}.values())
        upserted_catalog = sb.upsert("dish_catalog", dedup_catalog, on_conflict="slug")
        slug_to_id = {row["slug"]: row["id"] for row in upserted_catalog}

        # Fetch existing official entries (with dish names & menu_group) for discrepancy detection
        existing_official = sb.select(
            "daily_menu_entries",
            {
                "select": "id,meal_period,dish_id,menu_group,was_removed_from_official,dish:dish_catalog(name)",
                "menu_date": f"eq.{menu_date}",
                "source": "eq.official",
            },
        )

        # Keep multi-menu group labels (e.g. "Meni 1 · Vege") synced on already-stored official entries
        existing_by_key = {
            (row["meal_period"], row["dish_id"]): row for row in existing_official
        }
        for d in dishes:
            dish_id = slug_to_id.get(d["slug"])
            if not dish_id:
                continue
            prev_row = existing_by_key.get((d["meal_period"], dish_id))
            if prev_row and prev_row.get("menu_group") != d["menu_group"]:
                sb.patch(
                    "daily_menu_entries",
                    {"id": f"eq.{prev_row['id']}"},
                    {"menu_group": d["menu_group"]},
                )

        to_insert, removed_rows, change_logs = compute_meal_discrepancies(
            existing_official, dishes, slug_to_id
        )

        if to_insert:
            for row in to_insert:
                row["menu_date"] = menu_date
            sb.upsert(
                "daily_menu_entries",
                to_insert,
                on_conflict="menu_date,meal_period,dish_id",
            )
            total_entries += len(to_insert)

        for rem in removed_rows:
            sb.patch(
                "daily_menu_entries",
                {"id": f"eq.{rem['id']}"},
                {
                    "was_removed_from_official": True,
                    "official_changed_at": now_iso,
                },
            )

        if change_logs:
            for c in change_logs:
                c["menu_date"] = menu_date
            sb.upsert("menu_change_log", change_logs, on_conflict="id")
            total_changes += len(change_logs)

    return total_entries, total_changes


def run_crowd_learning_and_maintenance(sb: SupabaseRest, reset_weekly_if_monday: bool = False) -> None:
    """
    1. Daily learning: aggregates last 45 days of weighted crowd_reports per
       (day_of_week, 15-min slot, line_code) into `historical_crowd_profile`
       using Bayesian smoothing so each day of the week learns its own peak/quiet times
       without being skewed by a single outlier.
    2. Resets points_week = 0 on Mondays (Europe/Zagreb) when maintenance flag is set.
    """
    now = dt.datetime.now(ZAGREB_TZ)
    since = (now - dt.timedelta(days=45)).isoformat()

    reports = sb.select(
        "crowd_reports",
        {
            "select": "line_code,queue_stage,effective_weight,created_at",
            "created_at": f"gte.{since}",
            "limit": "5000",
        },
    )

    existing_profiles = sb.select(
        "historical_crowd_profile",
        {"select": "day_of_week,slot_15m,line_code,avg_stage,sample_count"},
    )
    prior_map: dict[tuple[int, int, str], float] = {
        (int(p["day_of_week"]), int(p["slot_15m"]), p["line_code"]): float(p["avg_stage"])
        for p in existing_profiles
    }

    buckets: dict[tuple[int, int, str], list[tuple[int, float]]] = {}
    for r in reports:
        ts = dt.datetime.fromisoformat(r["created_at"].replace("Z", "+00:00")).astimezone(
            ZAGREB_TZ
        )
        # Postgres DOW: 0=Sun, 1=Mon..6=Sat
        dow = (ts.weekday() + 1) % 7
        slot = ts.hour * 4 + (ts.minute // 15)
        key = (dow, slot, r["line_code"])
        buckets.setdefault(key, []).append(
            (int(r["queue_stage"]), float(r["effective_weight"]))
        )

    PRIOR_STRENGTH = 2.5
    profile_rows: list[dict[str, Any]] = []
    for (dow, slot, line_code), samples in buckets.items():
        total_w = sum(w for _, w in samples)
        if total_w <= 0:
            continue
        prior_stage = prior_map.get((dow, slot, line_code), 1.0 if line_code == "line_1" else 0.0)
        weighted_sum = sum(s * w for s, w in samples)
        smoothed_stage = round(
            (prior_stage * PRIOR_STRENGTH + weighted_sum) / (PRIOR_STRENGTH + total_w),
            2,
        )
        profile_rows.append(
            {
                "day_of_week": dow,
                "slot_15m": slot,
                "line_code": line_code,
                "avg_stage": smoothed_stage,
                "sample_count": len(samples),
                "updated_at": now.isoformat(),
            }
        )

    if profile_rows:
        sb.upsert(
            "historical_crowd_profile",
            profile_rows,
            on_conflict="day_of_week,slot_15m,line_code",
        )
        print(f"Updated {len(profile_rows)} learned historical crowd slots.")

    if reset_weekly_if_monday and now.weekday() == 0:
        sb.patch("profiles", {"points_week": "gt.0"}, {"points_week": 0})
        print("Weekly leaderboard points reset for Monday.")


def main() -> int:
    parser = argparse.ArgumentParser(description="SCVZ Varaždin menu scraper")
    parser.add_argument("--dry-run", action="store_true", help="Parse and print without writing to Supabase")
    parser.add_argument("--maintenance", action="store_true", help="Also run historical crowd & weekly points maintenance")
    args = parser.parse_args()

    print(f"Fetching {SCVZ_URL} ...")
    resp = requests.get(SCVZ_URL, headers=HEADERS, timeout=25)
    resp.raise_for_status()

    parsed = parse_scvz_html(resp.text)
    total_found = sum(len(v) for v in parsed.values())
    print(f"Parsed {total_found} dishes across {len(parsed)} date(s).")

    if args.dry_run:
        for d, items in parsed.items():
            print(f"\n=== {d} ({len(items)} jela) ===")
            for item in items:
                print(f"  [{item['meal_period']}/{item['category']}] {item['menu_group']}: {item['name']}")
        return 0

    sb_url = os.environ.get("SUPABASE_URL") or os.environ.get("NEXT_PUBLIC_SUPABASE_URL")
    sb_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not sb_url or not sb_key:
        print("ERROR: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.", file=sys.stderr)
        return 1

    sb = SupabaseRest(sb_url, sb_key)

    # Always ping schedule_rules so Supabase Free Tier stays awake even on days SCVZ has no menu published
    sb.select("schedule_rules", {"select": "day_type", "limit": "1"})

    if total_found > 0:
        inserted, changes = sync_menus_to_supabase(sb, parsed)
        print(f"Synced {inserted} new daily menu entries ({changes} official discrepancy change(s) logged).")
    else:
        print("No menu entries published on SCVZ page right now; Supabase keep-alive succeeded.")

    # Always update learned crowd profile daily; reset weekly leaderboard only on Monday maintenance runs
    run_crowd_learning_and_maintenance(sb, reset_weekly_if_monday=args.maintenance)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
