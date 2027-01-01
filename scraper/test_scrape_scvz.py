import unittest

from scrape_scvz import (
    compute_meal_discrepancies,
    infer_category,
    parse_croatian_date,
    parse_scvz_html,
    parse_scvz_schedule_overrides,
    slugify_hr,
)

SAMPLE_SCVZ_HTML = """
<!doctype html>
<html lang="hr">
<body>
  <h1 class="date-title">Jelovnik <span class="date">03.12.2026.</span></h1>
  <div class="choose-date">
    <a href="#d1">Četvrtak 03.12.2026.</a>
    <a href="#d2">Petak 04.12.2026.</a>
  </div>

  <div class="jelovnik-content" id="d1">
    <h3>Ručak</h3>
    <p>
      1.
      Krem juha od povrća
      Bečki odrezak
      Pommes frites
      Kupus salata
      Puding od čokolade
    </p>
    <p>
      2.
      Goveđa juha
      Šampinjoni zapečeni
      sa sirom
      Riža
      Kompot od breskve
    </p>
    <p>
      Vege
      Krem juha od povrća
      Pohani sir
      Kupus salata
    </p>
    <p>
      Jela na narudžbu
      Ćevapi
    </p>
    <h3>Večera</h3>
    <p>
      1.
      Bolognese tjestenina
      Zelena salata
      Svaki meni sadrži kruh
    </p>
  </div>

  <div class="jelovnik-content" id="d2">
    <h3>Ručak</h3>
    <p>
      1.
      Riblja juha
      Pohani oslić
      Krumpir salata
    </p>
  </div>
</body>
</html>
"""


class TestScvzScraper(unittest.TestCase):
    def test_slugify_and_croatian_dates(self) -> None:
        self.assertEqual(slugify_hr("Ćevapi s lukom i đumbirom"), "cevapi-s-lukom-i-dumbirom")
        self.assertEqual(slugify_hr("Šampinjoni zapečeni sa sirom"), "sampinjoni-zapeceni-sa-sirom")
        self.assertEqual(parse_croatian_date("Četvrtak 03.12.2026."), "2026-12-03")
        self.assertIsNone(parse_croatian_date("31.02.2026."))
        self.assertIsNone(parse_croatian_date("bez datuma"))

    def test_category_keeps_staples_out_of_pult_dessert(self) -> None:
        self.assertEqual(infer_category("Puding od čokolade", "Meni 1"), "extra")
        self.assertEqual(infer_category("Kompot od breskve", "Meni 2"), "extra")
        self.assertEqual(infer_category("Voćni jogurt", "Meni 1"), "extra")
        self.assertEqual(infer_category("Krem juha od povrća", "Meni 1"), "soup")
        self.assertEqual(infer_category("Kupus salata", "Meni 1"), "salad")
        self.assertEqual(infer_category("Pommes frites", "Meni 1"), "side")
        self.assertEqual(infer_category("Bečki odrezak", "Meni 1"), "main")

    def test_parse_scvz_html_groups_wrapped_lines_and_dedup(self) -> None:
        parsed = parse_scvz_html(SAMPLE_SCVZ_HTML)
        self.assertIn("2026-12-03", parsed)
        self.assertIn("2026-12-04", parsed)

        day1 = parsed["2026-12-03"]
        by_key = {(d["meal_period"], d["slug"]): d for d in day1}

        # Wrapped lowercase line merged cleanly
        self.assertIn(("lunch", "sampinjoni-zapeceni-sa-sirom"), by_key)
        self.assertEqual(
            by_key[("lunch", "sampinjoni-zapeceni-sa-sirom")]["menu_group"],
            "Meni 2",
        )

        # Shared dish across Meni 1 and Vege keeps combined group label
        self.assertEqual(
            by_key[("lunch", "krem-juha-od-povrca")]["menu_group"],
            "Meni 1 · Vege",
        )
        self.assertEqual(
            by_key[("lunch", "kupus-salata")]["menu_group"],
            "Meni 1 · Vege",
        )

        # Jela na narudžbu group preserved
        self.assertEqual(
            by_key[("lunch", "cevapi")]["menu_group"],
            "Jela na narudžbu",
        )

        # Boilerplate line skipped
        self.assertNotIn(("dinner", "svaki-meni-sadrzi-kruh"), by_key)

    def test_parse_inline_prefix_and_br_markup(self) -> None:
        sample = """
        <h1 class="date-title">Studentski jelovnik <span class="date">02.12.2026.</span></h1>
        <div class="choose-date"><a class="active">02.12.2026.</a></div>
        <div class="jelovnik-content active">
          <h3>RUČAK</h3>
          <p>Goveđa juha s rezancima</p>
          <p>Meni 1: Bečki odrezak<br/>Pommes frites<br/>Salata od kupusa</p>
          <h3>VEČERA</h3>
          <p>1.<br/>Tjestenina s mljevenim mesom<br/>Puding - čokolada</p>
        </div>
        """
        res = parse_scvz_html(sample)
        items = res["2026-12-02"]
        by_name = {i["name"]: i for i in items}
        self.assertEqual(by_name["Bečki odrezak"]["menu_group"], "Meni 1")
        self.assertEqual(by_name["Tjestenina s mljevenim mesom"]["category"], "main")
        self.assertEqual(by_name["Puding - čokolada"]["category"], "extra")

    def test_empty_or_corrupt_html_returns_empty_without_crashing(self) -> None:
        self.assertEqual(parse_scvz_html(""), {})
        self.assertEqual(parse_scvz_html("<html><body><p>Održavanje</p></body></html>"), {})

    def test_discrepancy_guard_blocks_wipe_on_empty_or_truncated_scrape(self) -> None:
        existing = [
            {"id": f"e{i}", "meal_period": "lunch", "dish_id": f"d{i}", "was_removed_from_official": False, "dish": {"name": f"Jelo {i}"}}
            for i in range(1, 7)
        ]
        slug_to_id = {f"jelo-{i}": f"d{i}" for i in range(1, 7)}
        slug_to_id["novo-jelo"] = "d99"

        # Empty incoming scrape -> zero removals
        to_insert, removed, logs = compute_meal_discrepancies(existing, [], slug_to_id)
        self.assertEqual(to_insert, [])
        self.assertEqual(removed, [])
        self.assertEqual(logs, [])

        # Severely truncated incoming scrape (1 item vs 6 existing) -> no mass wipe
        truncated = [{"meal_period": "lunch", "slug": "jelo-1", "name": "Jelo 1", "menu_group": "Meni 1"}]
        _, removed_trunc, _ = compute_meal_discrepancies(existing, truncated, slug_to_id)
        self.assertEqual(removed_trunc, [])

        # Realistic mid-week swap (5 kept + 1 swapped) -> detects 1 added + 1 removed
        swapped = [
            {"meal_period": "lunch", "slug": f"jelo-{i}", "name": f"Jelo {i}", "menu_group": "Meni 1"}
            for i in range(1, 6)
        ] + [
            {"meal_period": "lunch", "slug": "novo-jelo", "name": "Novo jelo", "menu_group": "Meni 1"}
        ]
        ins, rem, chg = compute_meal_discrepancies(existing, swapped, slug_to_id)
        self.assertEqual(len(ins), 1)
        self.assertEqual(len(rem), 1)
        self.assertEqual(rem[0]["dish_id"], "d6")
        self.assertEqual({c["change_type"] for c in chg}, {"added", "removed"})

    def test_parse_new_year_holiday_notice_and_year_rollover(self) -> None:
        holiday_html = """
        <div class="page-post-content">
          <div class="breadcrumbs"><div class="container">SCV / Jelovnik</div></div>
          <div class="container">
            <h1 class="date-title">Studentski jelovnik <span class="date">01.01.2027.</span></h1>
            <div class="row">
              <div class="col-md-3"><div class="choose-date">Odaberi jelovnik po danima:</div></div>
              <div class="col-md-9"></div>
            </div>
            <p class="has-medium-font-size wp-block-paragraph">
              Od 28. – 30.12. restoran radi od 10 do 18 sati, a 31.12. i 1.1. (četvrtak i petak) ne radi.
            </p>
            <p class="has-medium-font-size wp-block-paragraph">
              Od 2. do 6.1. restoran radi od 10 do 18 sati.
            </p>
          </div>
        </div>
        """
        overrides = parse_scvz_schedule_overrides(holiday_html)
        by_date = {ov["override_date"]: ov for ov in overrides}
        self.assertEqual(len(by_date), 10)
        self.assertNotIn("2027-01-12", by_date)

        # Dec 28-30 of 2026: open 10:00-18:00
        for d in ("2026-12-28", "2026-12-29", "2026-12-30"):
            self.assertIn(d, by_date)
            self.assertFalse(by_date[d]["is_closed"])
            self.assertEqual(by_date[d]["open_time"], "10:00")
            self.assertEqual(by_date[d]["close_time"], "18:00")
            window_keys = [w["key"] for w in by_date[d]["windows"]]
            self.assertEqual(window_keys, ["breakfast", "lunch", "orders_afternoon"])

        # Dec 31, 2026 & Jan 1, 2027: closed all day
        for d in ("2026-12-31", "2027-01-01"):
            self.assertIn(d, by_date)
            self.assertTrue(by_date[d]["is_closed"])
            self.assertEqual(by_date[d]["windows"], [])

        # Jan 2-6, 2027: open 10:00-18:00
        for d in ("2027-01-02", "2027-01-03", "2027-01-04", "2027-01-05", "2027-01-06"):
            self.assertIn(d, by_date)
            self.assertFalse(by_date[d]["is_closed"])
            self.assertEqual(by_date[d]["open_time"], "10:00")
            self.assertEqual(by_date[d]["close_time"], "18:00")

        # Notice text preserved cleanly
        self.assertIn("31.12. i 1.1.", by_date["2027-01-01"]["note"])
        self.assertIn("Od 2. do 6.1.", by_date["2027-01-01"]["note"])

        # Dish parser must not treat holiday paragraphs as dishes
        self.assertEqual(parse_scvz_html(holiday_html), {})

    def test_parse_single_holiday_and_shorthand_list(self) -> None:
        html = """
        <div class="page-post-content">
          <div class="container">
            <h1 class="date-title">Studentski jelovnik <span class="date">20.12.2026.</span></h1>
            <p>24., 25. i 26.12. restoran ne radi. Od 27.12. do 30.12. restoran radi od 09:30 do 16:00 sati.</p>
          </div>
        </div>
        """
        overrides = parse_scvz_schedule_overrides(html)
        by_date = {ov["override_date"]: ov for ov in overrides}
        for d in ("2026-12-24", "2026-12-25", "2026-12-26"):
            self.assertTrue(by_date[d]["is_closed"])
        for d in ("2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30"):
            self.assertFalse(by_date[d]["is_closed"])
            self.assertEqual(by_date[d]["open_time"], "09:30")
            self.assertEqual(by_date[d]["close_time"], "16:00")


if __name__ == "__main__":
    unittest.main()
