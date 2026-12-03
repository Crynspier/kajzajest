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


def test_parse_real_scvz_columns():
    sample = """
    <h1 class="date-title">Studentski jelovnik <span class="date">03.12.2026.</span></h1>
    <div class="choose-date"><a class="active">03.12.2026.</a></div>
    <div class="jelovnik-content active">
      <h3>Ručak</h3>
      <p>1.<br/>Bistra juha<br/>Pečena piletina<br/>Mlinci<br/>Zelena salata<br/>Kompot od breskvi</p>
      <p>Vege<br/>Šampinjoni zapečeni<br/>sa sirom<br/>Zelena salata</p>
      <p>Jela na narudžbu<br/>Pljeskavica sa sirom</p>
      <h3>Večera</h3>
      <p>1.<br/>Tjestenina s mljevenim mesom<br/>Puding - čokolada</p>
    </div>
    """
    res = parse_scvz_html(sample)
    items = res["2026-12-03"]
    names = [i["name"] for i in items]
    assert "Vege" not in names and "Jela na narudžbu" not in names, names
    assert "Šampinjoni zapečeni sa sirom" in names, names
    by_name = {i["name"]: i for i in items}
    assert by_name["Pečena piletina"]["menu_group"] == "Meni 1"
    assert by_name["Šampinjoni zapečeni sa sirom"]["menu_group"] == "Vege"
    assert by_name["Zelena salata"]["menu_group"] == "Meni 1 · Vege"
    assert by_name["Kompot od breskvi"]["category"] == "extra"
    assert by_name["Puding - čokolada"]["category"] == "extra"
    assert by_name["Pljeskavica sa sirom"]["menu_group"] == "Jela na narudžbu"
    assert by_name["Tjestenina s mljevenim mesom"]["category"] == "main"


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
    test_parse_real_scvz_columns()
    test_discrepancy_detection()
