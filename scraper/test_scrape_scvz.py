from scrape_scvz import compute_meal_discrepancies, parse_scvz_html


def test_parse_scvz_html():
    sample = """
    <h1 class="date-title">Studentski jelovnik <span class="date">02.12.2026.</span></h1>
    <div class="choose-date"><a class="active">02.12.2026.</a></div>
    <div class="jelovnik-content active">
      <h3>RUČAK</h3>
      <p>Goveđa juha s rezancima</p>
      <p>Meni 1: Bečki odrezak
Pommes frites
Salata od kupusa</p>
      <h3>VEČERA</h3>
      <p>Grah varivo s kobasicom</p>
    </div>
    """
    res = parse_scvz_html(sample)
    assert "2026-12-02" in res, res
    items = res["2026-12-02"]
    assert len(items) == 5, items
    assert items[0]["category"] == "soup"
    assert items[1]["meal_period"] == "lunch"
    assert items[1]["name"] == "Bečki odrezak"
    assert items[2]["category"] == "side"
    assert items[3]["category"] == "salad"
    assert items[4]["meal_period"] == "dinner"


def test_discrepancy_detection():
    # Monday published Friday lunch: Lazanje + Juha
    existing = [
        {"id": "e1", "meal_period": "lunch", "dish_id": "d_lazanje", "was_removed_from_official": False, "dish": {"name": "Lazanje"}},
        {"id": "e2", "meal_period": "lunch", "dish_id": "d_juha", "was_removed_from_official": False, "dish": {"name": "Juha"}},
    ]
    # Thursday scrape shows Friday lunch changed: Grah replaced Lazanje
    incoming = [
        {"slug": "juha", "name": "Juha", "meal_period": "lunch", "menu_group": "Ručak"},
        {"slug": "grah", "name": "Grah s kobasicom", "meal_period": "lunch", "menu_group": "Ručak"},
    ]
    slug_to_id = {"juha": "d_juha", "grah": "d_grah"}

    to_insert, removed, logs = compute_meal_discrepancies(existing, incoming, slug_to_id)
    assert len(to_insert) == 1 and to_insert[0]["dish_id"] == "d_grah"
    assert len(removed) == 1 and removed[0]["id"] == "e1"
    assert len(logs) == 2
    assert {l["change_type"] for l in logs} == {"added", "removed"}
    print("Python scraper + discrepancy tests PASSED.")


if __name__ == "__main__":
    test_parse_scvz_html()
    test_discrepancy_detection()
