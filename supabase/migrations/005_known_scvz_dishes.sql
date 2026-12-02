-- =============================================================================
-- Kajzajest — Migration 005: Known SCVZ Varaždin Starter Dish Catalog
-- Enriches autocomplete for "Dodatno izvan menija"; automatically expanded over
-- time by the daily SCVZ scraper whenever official menus are published.
-- =============================================================================

insert into public.dish_catalog (slug, name, category, is_order_item, is_curated)
values
  ('pohani-sir', 'Pohani sir', 'main', false, true),
  ('pileci-becki-odrezak', 'Pileći bečki odrezak', 'main', false, true),
  ('svinjski-becki-odrezak', 'Svinjski bečki odrezak', 'main', false, true),
  ('pileci-file-sa-zara', 'Pileći file sa žara', 'main', false, true),
  ('zagrebacki-odrezak', 'Zagrebački odrezak', 'main', false, true),
  ('lazanje-bolognese', 'Lazanje bolognese', 'main', false, true),
  ('spageti-bolognese', 'Špageti bolognese', 'main', false, true),
  ('spageti-carbonara', 'Špageti carbonara', 'main', false, true),
  ('grah-varivo-s-kobasicom', 'Grah varivo s kobasicom', 'main', false, true),
  ('cufte-u-umaku-od-rajcice', 'Ćufte u umaku od rajčice', 'main', false, true),
  ('sarma', 'Sarma', 'main', false, true),
  ('musaka', 'Musaka', 'main', false, true),
  ('rizoto-s-piletinom', 'Rižoto s piletinom', 'main', false, true),
  ('pohani-oslic', 'Pohani oslić', 'main', false, true),
  ('pileci-paprikas', 'Pileći paprikaš', 'main', false, true),
  ('fasiranci', 'Faširanci', 'main', false, true),
  ('palacinke', 'Palačinke', 'extra', false, true),
  ('pommes-frites', 'Pommes frites', 'side', false, true),
  ('pire-krumpir', 'Pire krumpir', 'side', false, true),
  ('peceni-krumpir', 'Pečeni krumpir', 'side', false, true),
  ('mlinci', 'Mlinci', 'side', false, true),
  ('rizi-bizi', 'Rizi-bizi', 'side', false, true),
  ('goveda-juha-s-rezancima', 'Goveđa juha s rezancima', 'soup', false, true),
  ('krem-juha-od-gljiva', 'Krem juha od gljiva', 'soup', false, true),
  ('salata-od-kupusa', 'Salata od kupusa', 'salad', false, true),
  ('zelena-salata', 'Zelena salata', 'salad', false, true)
on conflict (slug) do nothing;
