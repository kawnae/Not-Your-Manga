-- Username-only public profiles.
-- Forward-only: removes display_name and keeps username as the sole public identity.
-- Do not auto-push this migration.

-- ---------------------------------------------------------------------------
-- Existing auth metadata cleanup
-- Remove only this app's old custom display_name key.
-- ---------------------------------------------------------------------------

update auth.users
set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'display_name'
where coalesce(raw_user_meta_data, '{}'::jsonb) ? 'display_name';

-- ---------------------------------------------------------------------------
-- Profiles table and docs
-- ---------------------------------------------------------------------------

alter table public.profiles
  drop constraint if exists profiles_display_name_length;

-- Drop any existing policies that reference display_name
-- before removing the column (RLS policies may otherwise block the ALTER).
drop policy if exists "profiles_select_public_complete" on public.profiles;
drop policy if exists "profiles_select_complete_anon" on public.profiles;
drop policy if exists "profiles_select_authenticated" on public.profiles;

alter table public.profiles
  drop column if exists display_name;

comment on table public.profiles is
  'Application profile. Source of truth for username as the sole public profile identity. Never stores email.';

comment on column public.profiles.username is
  'Public username shown across the application. Null means onboarding is incomplete.';

-- ---------------------------------------------------------------------------
-- Signup trigger
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta_username text;
begin
  meta_username := nullif(
    pg_catalog.lower(pg_catalog.btrim(coalesce(new.raw_user_meta_data ->> 'username', ''))),
    ''
  );

  if meta_username is not null then
    if public.is_reserved_username(meta_username)
      or meta_username !~ '^[a-z0-9_]+$'
      or meta_username ~ '^_'
      or meta_username ~ '_$'
      or pg_catalog.char_length(meta_username) < 3
      or pg_catalog.char_length(meta_username) > 24
    then
      raise exception 'INVALID_USERNAME' using errcode = '22023';
    end if;
  end if;

  insert into public.profiles (id, username)
  values (new.id, meta_username);

  return new;
exception
  when unique_violation then
    raise exception 'USERNAME_TAKEN' using errcode = '23505';
end;
$$;

revoke all on function public.handle_new_user() from public;
revoke all on function public.handle_new_user() from anon;
revoke all on function public.handle_new_user() from authenticated;
grant execute on function public.handle_new_user() to supabase_auth_admin;

-- ---------------------------------------------------------------------------
-- RLS: profile is complete when username exists.
-- ---------------------------------------------------------------------------

create policy "profiles_select_complete_anon"
  on public.profiles for select to anon
  using (username is not null);

create policy "profiles_select_authenticated"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or username is not null
  );

-- ---------------------------------------------------------------------------
-- Column grants
-- ---------------------------------------------------------------------------

revoke update on table public.profiles from authenticated;
grant update (username) on table public.profiles to authenticated;
