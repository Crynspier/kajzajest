-- =============================================================================
-- Menza VŽ Live — Initial Schema, RLS Policies, Views & Triggers
-- Run in Supabase SQL Editor or via `supabase db push`
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. PROFILES (1:1 with auth.users, supports anonymous + linked OAuth/Email)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text unique not null,
  display_name text,
  avatar_source text not null default 'monogram'
    check (avatar_source in ('google', 'discord', 'monogram')),
  google_avatar_url text,
  discord_avatar_url text,
  faculty text
    check (faculty is null or faculty in ('foi', 'sjever', 'gfv', 'ttf', 'other')),
  is_anonymous boolean not null default false,
  hide_faculty_when_anon boolean not null default false,
  -- Silent anti-troll weight: NEVER exposed in public_profiles
  trust_score numeric(4,2) not null default 1.00
    check (trust_score >= 0.10 and trust_score <= 2.00),
  points_total integer not null default 0,
  points_week integer not null default 0,
  reports_total integer not null default 0,
  reports_accurate integer not null default 0,
  streak_days integer not null default 0,
  last_active_date date,
  role text not null default 'user'
    check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_points_week on public.profiles (points_week desc, points_total desc);
create index if not exists idx_profiles_points_total on public.profiles (points_total desc);
create index if not exists idx_profiles_faculty on public.profiles (faculty);

-- Trigger to auto-create profile for every new auth.user (anonymous or OAuth)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_suffix text;
  v_handle text;
  v_provider text;
  v_avatar text;
  v_name text;
begin
  v_suffix := substr(replace(new.id::text, '-', ''), 1, 8);
  v_handle := 'student_' || v_suffix;
  v_provider := coalesce(new.raw_app_meta_data->>'provider', '');
  v_avatar := coalesce(
    new.raw_user_meta_data->>'avatar_url',
    new.raw_user_meta_data->>'picture'
  );
  v_name := coalesce(
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'name',
    (new.raw_user_meta_data->'custom_claims')->>'global_name'
  );

  insert into public.profiles (
    id,
    handle,
    display_name,
    avatar_source,
    google_avatar_url,
    discord_avatar_url,
    is_anonymous
  )
  values (
    new.id,
    v_handle,
    case when v_provider in ('google', 'discord') then left(v_name, 32) else null end,
    case
      when v_provider = 'google' and v_avatar is not null then 'google'
      when v_provider = 'discord' and v_avatar is not null then 'discord'
      else 'monogram'
    end,
    case when v_provider = 'google' then v_avatar else null end,
    case when v_provider = 'discord' then v_avatar else null end,
    false
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Public privacy-safe view for leaderboard & /u/[handle]
-- Strictly masks identity fields when is_anonymous = true and NEVER exposes trust_score
create or replace view public.public_profiles as
select
  p.id,
  p.handle,
  case
    when p.is_anonymous then 'Anonimni student #' || upper(right(p.handle, 4))
    else coalesce(nullif(trim(p.display_name), ''), p.handle)
  end as public_name,
  case
    when p.is_anonymous then null
    when p.avatar_source = 'google' then p.google_avatar_url
    when p.avatar_source = 'discord' then p.discord_avatar_url
    else null
  end as public_avatar_url,
  case
    when p.is_anonymous then 'monogram'
    else p.avatar_source
  end as public_avatar_source,
  case
    when p.is_anonymous and p.hide_faculty_when_anon then null
    else p.faculty
  end as public_faculty,
  p.is_anonymous,
  p.points_total,
  p.points_week,
  p.reports_total,
  p.reports_accurate,
  case
    when p.reports_total > 0 then round((p.reports_accurate::numeric / p.reports_total::numeric) * 100)::integer
    else null
  end as accuracy_pct,
  p.streak_days,
  p.created_at
from public.profiles p;

-- -----------------------------------------------------------------------------
-- 2. GPS CHECK-INS (Unlocks 2-hour window for star ratings)
-- -----------------------------------------------------------------------------
create table if not exists public.check_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  gps_zone text not null check (gps_zone in ('menza', 'dom')),
  distance_m integer not null,
  accuracy_m integer not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '2 hours')
);

create index if not exists idx_check_ins_user_expires on public.check_ins (user_id, expires_at desc);

-- -----------------------------------------------------------------------------
-- 3. CROWD REPORTS & LIVE LINE STATE (Red 1 & Red 2 / Narudžbe)
-- -----------------------------------------------------------------------------
create table if not exists public.crowd_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  line_code text not null check (line_code in ('line_1', 'line_2')),
  line_2_mode text check (line_2_mode is null or line_2_mode in ('closed', 'orders', 'both_open')),
  queue_stage smallint not null check (queue_stage between 0 and 3),
  gps_zone text not null check (gps_zone in ('menza', 'dom')),
  effective_weight numeric(5,3) not null,
  consensus_evaluated boolean not null default false,
  consensus_matched boolean,
  created_at timestamptz not null default now()
);

create index if not exists idx_crowd_reports_line_created on public.crowd_reports (line_code, created_at desc);
create index if not exists idx_crowd_reports_user_line_created on public.crowd_reports (user_id, line_code, created_at desc);

create table if not exists public.live_line_state (
  line_code text primary key check (line_code in ('line_1', 'line_2')),
  line_2_mode text check (line_2_mode is null or line_2_mode in ('closed', 'orders', 'both_open')),
  current_stage smallint not null default 0 check (current_stage between 0 and 3),
  wait_min_low smallint not null default 0,
  wait_min_high smallint not null default 3,
  confidence_label text not null default 'estimate'
    check (confidence_label in ('high', 'medium', 'low', 'estimate')),
  confidence_score smallint not null default 0 check (confidence_score between 0 and 100),
  recent_report_count integer not null default 0,
  is_live boolean not null default false,
  last_report_at timestamptz,
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 4. DISH CATALOG, DAILY MENU ENTRIES, STATUS VOTES & RATINGS
-- -----------------------------------------------------------------------------
create table if not exists public.dish_catalog (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  category text not null check (category in (
    'soup', 'main', 'side', 'salad', 'dessert', 'fruit', 'bakery',
    'order_morning', 'order_hot', 'extra'
  )),
  is_order_item boolean not null default false,
  is_curated boolean not null default true,
  historical_avg_rating numeric(3,2) not null default 0,
  historical_rating_count integer not null default 0,
  weekday_stats jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_dish_catalog_category on public.dish_catalog (category);

create table if not exists public.daily_menu_entries (
  id uuid primary key default gen_random_uuid(),
  menu_date date not null,
  meal_period text not null check (meal_period in ('breakfast', 'lunch', 'dinner', 'orders', 'all_day')),
  dish_id uuid not null references public.dish_catalog(id) on delete cascade,
  menu_group text,
  source text not null check (source in ('official', 'crowdsourced', 'permanent_order')),
  availability_status text not null default 'available'
    check (availability_status in ('available', 'low', 'sold_out', 'unconfirmed')),
  confidence_score smallint not null default 75 check (confidence_score between 0 and 100),
  available_votes integer not null default 0,
  low_votes integer not null default 0,
  sold_out_votes integer not null default 0,
  today_rating_avg numeric(3,2) not null default 0,
  today_rating_count integer not null default 0,
  last_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (menu_date, meal_period, dish_id)
);

create index if not exists idx_daily_menu_date_period on public.daily_menu_entries (menu_date, meal_period);

create table if not exists public.dish_status_votes (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.daily_menu_entries(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  vote text not null check (vote in ('available', 'low', 'sold_out')),
  gps_zone text not null check (gps_zone in ('menza', 'dom')),
  effective_weight numeric(5,3) not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_dish_votes_entry_created on public.dish_status_votes (entry_id, created_at desc);
create index if not exists idx_dish_votes_user_entry on public.dish_status_votes (user_id, entry_id, created_at desc);

create table if not exists public.dish_ratings (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.daily_menu_entries(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (entry_id, user_id)
);

create index if not exists idx_dish_ratings_entry on public.dish_ratings (entry_id);

-- -----------------------------------------------------------------------------
-- 5. POINT LEDGER, SCHEDULE RULES & HISTORICAL CROWD PROFILE
-- -----------------------------------------------------------------------------
create table if not exists public.point_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  points integer not null,
  ref_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists idx_point_ledger_user_created on public.point_ledger (user_id, created_at desc);

create table if not exists public.schedule_rules (
  id uuid primary key default gen_random_uuid(),
  day_type text not null check (day_type in ('weekday', 'saturday', 'sunday', 'holiday_override')),
  override_date date unique,
  open_time text not null,
  close_time text not null,
  windows jsonb not null default '[]'::jsonb,
  note text,
  is_closed boolean not null default false,
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_schedule_rules_day_type_non_override
  on public.schedule_rules (day_type)
  where override_date is null;

create table if not exists public.historical_crowd_profile (
  day_of_week smallint not null check (day_of_week between 0 and 6),
  slot_15m smallint not null check (slot_15m between 0 and 95),
  line_code text not null check (line_code in ('line_1', 'line_2')),
  avg_stage numeric(3,2) not null,
  sample_count integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (day_of_week, slot_15m, line_code)
);

-- -----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS)
-- All writes to voting/scoring/crowd tables go through server API routes using
-- the service role key so GPS, Turnstile, cooldowns & trust_score cannot be bypassed.
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.check_ins enable row level security;
alter table public.crowd_reports enable row level security;
alter table public.live_line_state enable row level security;
alter table public.dish_catalog enable row level security;
alter table public.daily_menu_entries enable row level security;
alter table public.dish_status_votes enable row level security;
alter table public.dish_ratings enable row level security;
alter table public.point_ledger enable row level security;
alter table public.schedule_rules enable row level security;
alter table public.historical_crowd_profile enable row level security;

-- Profiles: users can only read their own full profile row (excluding service-only columns handled in API)
drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile"
  on public.profiles for select
  using (auth.uid() = id);

-- Public read policies for live display data
drop policy if exists "Public read live_line_state" on public.live_line_state;
create policy "Public read live_line_state"
  on public.live_line_state for select using (true);

drop policy if exists "Public read dish_catalog" on public.dish_catalog;
create policy "Public read dish_catalog"
  on public.dish_catalog for select using (true);

drop policy if exists "Public read daily_menu_entries" on public.daily_menu_entries;
create policy "Public read daily_menu_entries"
  on public.daily_menu_entries for select using (true);

drop policy if exists "Public read schedule_rules" on public.schedule_rules;
create policy "Public read schedule_rules"
  on public.schedule_rules for select using (true);

drop policy if exists "Public read historical_crowd_profile" on public.historical_crowd_profile;
create policy "Public read historical_crowd_profile"
  on public.historical_crowd_profile for select using (true);

-- Users can read their own check-ins, ratings, and point history
drop policy if exists "Users read own check_ins" on public.check_ins;
create policy "Users read own check_ins"
  on public.check_ins for select using (auth.uid() = user_id);

drop policy if exists "Users read own dish_ratings" on public.dish_ratings;
create policy "Users read own dish_ratings"
  on public.dish_ratings for select using (auth.uid() = user_id);

drop policy if exists "Users read own point_ledger" on public.point_ledger;
create policy "Users read own point_ledger"
  on public.point_ledger for select using (auth.uid() = user_id);

-- Grant SELECT on public_profiles view to anon & authenticated roles
grant select on public.public_profiles to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 7. REALTIME PUBLICATION
-- Enable Realtime only on lightweight state tables to stay well within free tier
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'live_line_state'
  ) then
    alter publication supabase_realtime add table public.live_line_state;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'daily_menu_entries'
  ) then
    alter publication supabase_realtime add table public.daily_menu_entries;
  end if;
end $$;
