-- =============================================================================
-- Migration 004: New users start non-anonymous by default (opt-in later on /profil)
-- =============================================================================

alter table public.profiles
  alter column is_anonymous set default false;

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
