-- Harden profile helper / auth signup trigger functions (Security Advisor).
-- Forward-only: does not edit 20260723120000_create_profiles.sql.
-- Do not auto-push this migration.

-- ---------------------------------------------------------------------------
-- public.is_reserved_username — lock search_path (behaviour unchanged)
-- ---------------------------------------------------------------------------

create or replace function public.is_reserved_username(candidate text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.lower(candidate) in (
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

-- ---------------------------------------------------------------------------
-- public.set_profiles_updated_at — lock search_path (behaviour unchanged)
-- ---------------------------------------------------------------------------

create or replace function public.set_profiles_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- public.handle_new_user — empty search_path + revoke client EXECUTE
-- SECURITY DEFINER retained: supabase_auth_admin cannot insert public.profiles.
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta_username text;
  meta_display text;
begin
  meta_username := nullif(
    pg_catalog.lower(pg_catalog.btrim(coalesce(new.raw_user_meta_data ->> 'username', ''))),
    ''
  );
  meta_display := nullif(
    pg_catalog.btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')),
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

  if meta_display is not null and pg_catalog.char_length(meta_display) > 50 then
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

-- Trigger already exists from the profiles migration; recreate to bind the
-- replaced function body without changing event/timing semantics.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- Clients must not call the SECURITY DEFINER signup seeder via RPC.
revoke all on function public.handle_new_user() from public;
revoke all on function public.handle_new_user() from anon;
revoke all on function public.handle_new_user() from authenticated;

-- Auth inserts into auth.users as supabase_auth_admin; PG14+ requires EXECUTE
-- on the trigger function for that role.
grant execute on function public.handle_new_user() to supabase_auth_admin;
