-- =============================================================================
-- Menza VŽ Live — Initial Seed Data
-- Schedule rules (exact Varaždin wall sign + weekend hours),
-- Live line initial rows, Dish catalog (Kolači, Voće, Peciva, Jela po narudžbi),
-- and baseline historical crowd profile.
-- =============================================================================

-- 1. Live line state rows
insert into public.live_line_state (
  line_code, line_2_mode, current_stage, wait_min_low, wait_min_high,
  confidence_label, confidence_score, recent_report_count, is_live
)
values
  ('line_1', null, 1, 5, 10, 'estimate', 0, 0, false),
  ('line_2', 'closed', 0, 0, 3, 'estimate', 0, 0, false)
on conflict (line_code) do nothing;

-- 2. Schedule rules (Studentski restoran Varaždin)
insert into public.schedule_rules (day_type, open_time, close_time, windows, note)
values
  (
    'weekday',
    '08:00',
    '22:00',
    '[
      {"key": "breakfast", "label": "Doručak & narudžbe", "start": "08:00", "end": "10:45", "is_orders": true, "meal_period": "breakfast"},
      {"key": "lunch", "label": "Ručak", "start": "11:00", "end": "15:00", "is_orders": false, "meal_period": "lunch"},
      {"key": "orders_afternoon", "label": "Jela po narudžbi", "start": "15:00", "end": "17:30", "is_orders": true, "meal_period": "orders"},
      {"key": "dinner", "label": "Večera", "start": "18:00", "end": "20:00", "is_orders": false, "meal_period": "dinner"},
      {"key": "orders_evening", "label": "Jela po narudžbi", "start": "20:00", "end": "21:00", "is_orders": true, "meal_period": "orders"}
    ]'::jsonb,
    'Radni dan — satnica obroka i narudžbi sa zida restorana'
  ),
  (
    'saturday',
    '09:00',
    '22:00',
    '[
      {"key": "breakfast", "label": "Doručak & narudžbe", "start": "09:00", "end": "10:45", "is_orders": true, "meal_period": "breakfast"},
      {"key": "lunch", "label": "Ručak", "start": "11:00", "end": "15:00", "is_orders": false, "meal_period": "lunch"},
      {"key": "orders_afternoon", "label": "Jela po narudžbi", "start": "15:00", "end": "17:30", "is_orders": true, "meal_period": "orders"},
      {"key": "dinner", "label": "Večera", "start": "18:00", "end": "20:00", "is_orders": false, "meal_period": "dinner"},
      {"key": "orders_evening", "label": "Jela po narudžbi", "start": "20:00", "end": "21:00", "is_orders": true, "meal_period": "orders"}
    ]'::jsonb,
    'Subota 09:00 – 22:00'
  ),
  (
    'sunday',
    '10:00',
    '22:00',
    '[
      {"key": "lunch", "label": "Ručak", "start": "11:00", "end": "15:00", "is_orders": false, "meal_period": "lunch"},
      {"key": "orders_afternoon", "label": "Jela po narudžbi", "start": "15:00", "end": "17:30", "is_orders": true, "meal_period": "orders"},
      {"key": "dinner", "label": "Večera", "start": "18:00", "end": "20:00", "is_orders": false, "meal_period": "dinner"},
      {"key": "orders_evening", "label": "Jela po narudžbi", "start": "20:00", "end": "21:00", "is_orders": true, "meal_period": "orders"}
    ]'::jsonb,
    'Nedjelja 10:00 – 22:00'
  )
on conflict do nothing;

-- 3. Dish Catalog — Unspecified daily items (Kolači, Voće, Peciva) + Permanent Order Menu
insert into public.dish_catalog (slug, name, category, is_order_item, is_curated)
values
  -- Kolači (~6 prepoznatljivih vrsta iz VŽ menze)
  ('kolac-cokoladni-biskvit', 'Čokoladni biskvit', 'dessert', false, true),
  ('kolac-pita-jabuka', 'Pita od jabuka', 'dessert', false, true),
  ('kolac-vocni-preljev', 'Voćni kolač sa slatkim preljevom', 'dessert', false, true),
  ('kolac-vocni-kremasti', 'Voćni kremasti (tipa ledeni vjetar)', 'dessert', false, true),
  ('kolac-cheesecake', 'Cheesecake', 'dessert', false, true),
  ('kolac-cokoladni-mousse', 'Čokoladni s laganom pjenom', 'dessert', false, true),
  ('kolac-drugi', 'Drugi kolač dana', 'dessert', false, true),

  -- Voće
  ('voce-banana', 'Banana', 'fruit', false, true),
  ('voce-jabuka', 'Jabuka', 'fruit', false, true),
  ('voce-naranca', 'Naranča', 'fruit', false, true),
  ('voce-kruska', 'Kruška / sezonsko voće', 'fruit', false, true),

  -- Peciva & Ekstra na pultu
  ('pecivo-kroasan', 'Kroasan', 'bakery', false, true),
  ('pecivo-malo', 'Malo pecivo', 'bakery', false, true),
  ('pecivo-klipic', 'Varaždinski klipić', 'bakery', false, true),

  -- Jela po narudžbi — Jutarnja ponuda (08:00 – 10:45)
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

  -- Jela po narudžbi — Topla ponuda (15:00 – 17:30, 20:00 – 21:00)
  ('narudzba-pizza', 'Pizza', 'order_hot', true, true),
  ('narudzba-svinjski-becki', 'Svinjski bečki odrezak', 'order_hot', true, true),
  ('narudzba-pileci-becki', 'Pileći bečki odrezak', 'order_hot', true, true),
  ('narudzba-pureci-becki', 'Pureći bečki odrezak', 'order_hot', true, true),
  ('narudzba-svinjski-pariski', 'Svinjski pariški odrezak', 'order_hot', true, true),
  ('narudzba-svinjski-naravni', 'Svinjski naravni odrezak', 'order_hot', true, true),
  ('narudzba-ljubljanski', 'Ljubljanski odrezak', 'order_hot', true, true),
  ('narudzba-zagrebacki', 'Zagrebački odrezak', 'order_hot', true, true),
  ('narudzba-cordon-bleu', 'Cordon bleu', 'order_hot', true, true),
  ('narudzba-pljeskavica-sir', 'Pljeskavica sa sirom', 'order_hot', true, true),
  ('narudzba-cevapi', 'Ćevapi', 'order_hot', true, true),
  ('narudzba-przene-lignje', 'Pržene lignje', 'order_hot', true, true),
  ('narudzba-lignje-sa-zara', 'Lignje sa žara', 'order_hot', true, true),
  ('narudzba-pommes-frites', 'Pommes frites', 'order_hot', true, true),
  ('narudzba-riza', 'Riža', 'order_hot', true, true),
  ('narudzba-kuhano-povrce', 'Kuhano povrće', 'order_hot', true, true)
on conflict (slug) do nothing;

-- 4. Seed reasonable initial baseline historical crowd profile (Mon-Fri lunch & dinner peaks)
-- slot_15m = hour * 4 + floor(minute / 15)
-- e.g. 12:00 = 48, 12:30 = 50, 13:00 = 52, 18:30 = 74
insert into public.historical_crowd_profile (day_of_week, slot_15m, line_code, avg_stage, sample_count)
select d, s, 'line_1',
  case
    when s between 32 and 41 then 0.50 -- 08:00-10:30 doručak
    when s between 44 and 46 then 0.90 -- 11:00-11:45 rani ručak
    when s between 47 and 53 then 2.30 -- 11:45-13:30 špica ručka (FOI + Sjever pauza)
    when s between 54 and 57 then 1.40 -- 13:30-14:30 srednji ručak
    when s between 58 and 59 then 0.60 -- 14:30-15:00 kraj ručka
    when s between 60 and 69 then 1.20 -- 15:00-17:30 narudžbe
    when s between 72 and 77 then 1.90 -- 18:00-19:30 večera špica
    when s between 78 and 83 then 1.00 -- 19:30-21:00 kasna večera/narudžbe
    else 0.00
  end,
  0
from generate_series(1, 5) as d,
     generate_series(32, 83) as s
on conflict (day_of_week, slot_15m, line_code) do nothing;

-- Weekend baseline (lighter)
insert into public.historical_crowd_profile (day_of_week, slot_15m, line_code, avg_stage, sample_count)
select d, s, 'line_1',
  case
    when s between 48 and 54 then 1.30
    when s between 72 and 77 then 1.10
    else 0.50
  end,
  0
from unnest(array[0, 6]) as d,
     generate_series(36, 83) as s
on conflict (day_of_week, slot_15m, line_code) do nothing;
