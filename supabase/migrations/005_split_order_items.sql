-- =============================================================================
-- Migration 005: Split bundled "/" permanent order items into individual dishes
-- =============================================================================

-- Uncurate old bundled slash items so they no longer appear in orderCatalog
update public.dish_catalog
set is_curated = false
where slug in (
  'narudzba-omlet-jaja',
  'narudzba-sir-burek',
  'narudzba-griz-riza',
  'narudzba-croissant-cornflakes',
  'narudzba-hrenovke-kobasice',
  'narudzba-namaz-sendvici',
  'narudzba-jogurt-puding',
  'narudzba-napici',
  'narudzba-becki',
  'narudzba-pariski-naravni',
  'narudzba-ljubljanski-zagrebacki',
  'narudzba-lignje',
  'narudzba-prilozi'
);

insert into public.dish_catalog (slug, name, category, is_order_item, is_curated)
values
  ('narudzba-omlet', 'Omlet', 'order_morning', true, true),
  ('narudzba-kuhana-jaja', 'Kuhana jaja', 'order_morning', true, true),
  ('narudzba-sir-s-vrhnjem', 'Sir s vrhnjem', 'order_morning', true, true),
  ('narudzba-burek-sa-sirom', 'Burek sa sirom', 'order_morning', true, true),
  ('narudzba-griz-na-mlijeku', 'Griz na mlijeku', 'order_morning', true, true),
  ('narudzba-riza-na-mlijeku', 'Riža na mlijeku', 'order_morning', true, true),
  ('narudzba-croissant', 'Croissant', 'order_morning', true, true),
  ('narudzba-cornflakes', 'Cornflakes', 'order_morning', true, true),
  ('narudzba-hrenovke', 'Hrenovke', 'order_morning', true, true),
  ('narudzba-kobasice', 'Kobasice', 'order_morning', true, true),
  ('narudzba-mlijecni-namaz', 'Mliječni namaz', 'order_morning', true, true),
  ('narudzba-pasteta', 'Pašteta', 'order_morning', true, true),
  ('narudzba-sendvici', 'Sendviči', 'order_morning', true, true),
  ('narudzba-jogurt', 'Jogurt', 'order_morning', true, true),
  ('narudzba-puding', 'Puding', 'order_morning', true, true),
  ('narudzba-caj', 'Čaj', 'order_morning', true, true),
  ('narudzba-kava', 'Kava', 'order_morning', true, true),
  ('narudzba-mlijeko', 'Mlijeko', 'order_morning', true, true),
  ('narudzba-cokoladno-mlijeko', 'Čokoladno mlijeko', 'order_morning', true, true),
  ('narudzba-sokovi', 'Sokovi', 'order_morning', true, true),
  ('narudzba-svinjski-becki', 'Svinjski bečki odrezak', 'order_hot', true, true),
  ('narudzba-pileci-becki', 'Pileći bečki odrezak', 'order_hot', true, true),
  ('narudzba-pureci-becki', 'Pureći bečki odrezak', 'order_hot', true, true),
  ('narudzba-svinjski-pariski', 'Svinjski pariški odrezak', 'order_hot', true, true),
  ('narudzba-svinjski-naravni', 'Svinjski naravni odrezak', 'order_hot', true, true),
  ('narudzba-ljubljanski', 'Ljubljanski odrezak', 'order_hot', true, true),
  ('narudzba-zagrebacki', 'Zagrebački odrezak', 'order_hot', true, true),
  ('narudzba-przene-lignje', 'Pržene lignje', 'order_hot', true, true),
  ('narudzba-lignje-sa-zara', 'Lignje sa žara', 'order_hot', true, true),
  ('narudzba-pommes-frites', 'Pommes frites', 'order_hot', true, true),
  ('narudzba-riza', 'Riža', 'order_hot', true, true),
  ('narudzba-kuhano-povrce', 'Kuhano povrće', 'order_hot', true, true)
on conflict (slug) do update set
  name = excluded.name,
  category = excluded.category,
  is_order_item = true,
  is_curated = true;
