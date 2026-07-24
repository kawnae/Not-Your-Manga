-- Profiles for Not Your Manga (Authentication Task 2.1)
-- Apply with the Supabase CLI or SQL editor against your project.

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_length check (
    username is null
    or char_length(username) between 3 and 24
  ),
  constraint profiles_username_charset check (
    username is null
    or username ~ '^[a-z0-9_]+$'
  ),
  constraint profiles_username_edges check (
    username is null
    or (
      username !~ '^_'
      and username !~ '_$'
    )
  ),
  constraint profiles_username_lowercase check (
    username is null
    or username = lower(username)
  ),
  constraint profiles_display_name_length check (
    display_name is null
    or char_length(display_name) between 1 and 50
  )
);

comment on table public.profiles is
  'Application profile. Source of truth for username and display_name. Never stores email.';

create index if not exists profiles_username_idx
  on public.profiles (username)
  where username is not null;

-- ---------------------------------------------------------------------------
-- Reserved usernames (routes / system names)
-- ---------------------------------------------------------------------------

create or replace function public.is_reserved_username(candidate text)
returns boolean
language sql
immutable
as $$
  select lower(candidate) in (
    'admin',
    'administrator',
    'api',
    'auth',
    'callback',
    'help',
    'library',
    'login',
    'logout',
    'me',
    'mod',
    'moderator',
    'notyourmanga',
    'null',
    'onboarding',
    'owner',
    'profile',
    'root',
    'settings',
    'sign-in',
    'sign-up',
    'signin',
    'signout',
    'signup',
    'staff',
    'support',
    'system',
    'undefined',
    'user',
    'username',
    'www'
  );
$$;

alter table public.profiles
  drop constraint if exists profiles_username_not_reserved;

alter table public.profiles
  add constraint profiles_username_not_reserved check (
    username is null
    or not public.is_reserved_username(username)
  );

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------

create or replace function public.set_profiles_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row
  execute function public.set_profiles_updated_at();

-- ---------------------------------------------------------------------------
-- Auth user → profile seed (same transaction as auth.users insert)
-- If this trigger raises (e.g. unique username), the auth.users insert rolls back.
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta_username text;
  meta_display text;
begin
  meta_username := nullif(lower(trim(coalesce(new.raw_user_meta_data ->> 'username', ''))), '');
  meta_display := nullif(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), '');

  -- Reject reserved / invalid usernames from metadata early with a clear error.
  if meta_username is not null then
    if public.is_reserved_username(meta_username)
      or meta_username !~ '^[a-z0-9_]+$'
      or meta_username ~ '^_'
      or meta_username ~ '_$'
      or char_length(meta_username) < 3
      or char_length(meta_username) > 24
    then
      raise exception 'INVALID_USERNAME' using errcode = '22023';
    end if;
  end if;

  if meta_display is not null and char_length(meta_display) > 50 then
    raise exception 'INVALID_DISPLAY_NAME' using errcode = '22023';
  end if;

  insert into public.profiles (id, username, display_name)
  values (new.id, meta_username, meta_display);

  return new;
exception
  when unique_violation then
    raise exception 'USERNAME_TAKEN' using errcode = '23505';
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

-- Safe public columns only (no email on this table). Complete profiles only.
drop policy if exists "profiles_select_public_complete" on public.profiles;
create policy "profiles_select_public_complete"
  on public.profiles
  for select
  to anon, authenticated
  using (username is not null and display_name is not null);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- No direct insert/delete for clients; inserts come from the security definer trigger.
revoke all on table public.profiles from anon;
grant select on table public.profiles to anon, authenticated;
grant update (username, display_name) on table public.profiles to authenticated;
