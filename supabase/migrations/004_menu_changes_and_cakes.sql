-- =============================================================================
-- Kajzajest — Migration 004: Weekly Menu Discrepancy Tracking & Refined Cakes
-- =============================================================================

-- 1. Track mid-week official menu changes directly on daily_menu_entries
alter table public.daily_menu_entries
  add column if not exists was_removed_from_official boolean not null default false,
  add column if not exists official_changed_at timestamptz;

-- 2. Immutable audit log of official SCVZ menu changes detected between scrapes
create table if not exists public.menu_change_log (
  id uuid primary key default gen_random_uuid(),
  menu_date date not null,
  meal_period text not null check (meal_period in ('breakfast', 'lunch', 'dinner', 'orders', 'all_day')),
  change_type text not null check (change_type in ('added', 'removed')),
  dish_id uuid references public.dish_catalog(id) on delete set null,
  dish_name text not null,
  detected_at timestamptz not null default now()
);

create index if not exists idx_menu_change_log_date on public.menu_change_log (menu_date, detected_at desc);

alter table public.menu_change_log enable row level security;

drop policy if exists "Public read menu_change_log" on public.menu_change_log;
create policy "Public read menu_change_log"
  on public.menu_change_log for select using (true);

-- 3. Refined Varaždin menza cake catalog names (only actual cakes seen in VŽ menza)
delete from public.dish_catalog
where slug in ('kolac-savijaca', 'kolac-panna-cotta');

insert into public.dish_catalog (slug, name, category, is_order_item, is_curated)
values
  ('kolac-cokoladni-biskvit', 'Čokoladne kocke (biskvit)', 'dessert', false, true),
  ('kolac-pita-jabuka', 'Pita od jabuka', 'dessert', false, true),
  ('kolac-vocni-preljev', 'Voćne kocke s preljevom', 'dessert', false, true),
  ('kolac-vocni-kremasti', 'Ledeni vjetar', 'dessert', false, true),
  ('kolac-cheesecake', 'Kolač od sira (Cheesecake)', 'dessert', false, true),
  ('kolac-cokoladni-mousse', 'Čokoladni mousse (lagana pjena)', 'dessert', false, true),
  ('kolac-drugi', 'Drugi kolač dana', 'dessert', false, true)
on conflict (slug) do update set
  name = excluded.name,
  category = excluded.category,
  is_curated = true;
