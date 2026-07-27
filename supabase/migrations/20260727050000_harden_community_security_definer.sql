-- Task 15 follow-up: move SECURITY DEFINER community helpers out of public.
-- Forward-only. Do not auto-push. Do not edit pushed migrations.
--
-- Root cause: Task 15 left authenticated-callable SECURITY DEFINER functions
-- in the exposed public schema. Security Advisor flags those as
-- "Signed-In Users Can Execute SECURITY DEFINER Function".
--
-- Fix:
-- 1. Create non-exposed private schema helpers (DEFINER, locked search_path).
-- 2. Drop public DEFINER helpers (CASCADE) and recreate RLS with
--    (select private.is_user_community_active()).
-- 3. Keep public.get_own_community_access() as SECURITY INVOKER wrapping a
--    private DEFINER row helper. No arbitrary-user status probe in public.
-- 4. Least-privilege grants only.

-- =========================================================================
-- private schema (not in PostgREST exposed schemas; do not add it)
-- =========================================================================

create schema if not exists private;

revoke all on schema private from public;
revoke all on schema private from anon;
grant usage on schema private to authenticated;

-- =========================================================================
-- Internal DEFINER helpers (arbitrary-user and auth.uid() forms)
-- =========================================================================

create or replace function private.is_user_banned(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_moderation_status ums
    where ums.user_id = p_user_id
      and ums.status = 'banned'
  );
$$;

create or replace function private.is_user_suspended(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_moderation_status ums
    where ums.user_id = p_user_id
      and ums.status = 'suspended'
      and ums.suspended_until > now()
  );
$$;

create or replace function private.is_user_community_active(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_user_id is not null
    and not private.is_user_banned(p_user_id)
    and not private.is_user_suspended(p_user_id);
$$;

create or replace function private.is_user_active(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_user_id is not null
    and not private.is_user_banned(p_user_id);
$$;

-- No-arg forms for RLS / self checks (always auth.uid()).
create or replace function private.is_user_banned()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_user_banned((select auth.uid()));
$$;

create or replace function private.is_user_suspended()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_user_suspended((select auth.uid()));
$$;

create or replace function private.is_user_community_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_user_community_active((select auth.uid()));
$$;

create or replace function private.is_user_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_user_active((select auth.uid()));
$$;

create or replace function private.user_has_admin_role(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    where ur.user_id = p_user_id
      and ur.role = 'admin'
  );
$$;

create or replace function private.count_admin_roles()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.user_roles ur
  where ur.role = 'admin';
$$;

-- Safe own-row summary for the INVOKER public RPC (no notes / reasons / actor IDs).
create or replace function private.get_own_community_access_row()
returns table (
  status text,
  restricted boolean,
  suspended_until timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_status text;
  v_until timestamptz;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '42501';
  end if;

  select ums.status, ums.suspended_until
    into v_status, v_until
  from public.user_moderation_status ums
  where ums.user_id = v_uid;

  if v_status is null
     or (v_status = 'suspended' and (v_until is null or v_until <= now()))
  then
    status := 'active';
    restricted := false;
    suspended_until := null;
    return next;
    return;
  end if;

  status := v_status;
  suspended_until := case when v_status = 'suspended' then v_until else null end;
  restricted := v_status = 'banned'
    or (v_status = 'suspended' and v_until > now());
  return next;
end;
$$;

comment on function private.is_user_community_active() is
  'RLS helper: caller may perform community writes when not banned/actively suspended.';
comment on function private.get_own_community_access_row() is
  'DEFINER helper for own safe community status. Not PostgREST-exposed.';

-- Exact private grants (no GRANT EXECUTE ON ALL).
revoke all on function private.is_user_banned(uuid) from public, anon, authenticated, service_role;
revoke all on function private.is_user_suspended(uuid) from public, anon, authenticated, service_role;
revoke all on function private.is_user_community_active(uuid) from public, anon, authenticated, service_role;
revoke all on function private.is_user_active(uuid) from public, anon, authenticated, service_role;
revoke all on function private.is_user_banned() from public, anon, authenticated, service_role;
revoke all on function private.is_user_suspended() from public, anon, authenticated, service_role;
revoke all on function private.is_user_community_active() from public, anon, authenticated, service_role;
revoke all on function private.is_user_active() from public, anon, authenticated, service_role;
revoke all on function private.user_has_admin_role(uuid) from public, anon, authenticated, service_role;
revoke all on function private.count_admin_roles() from public, anon, authenticated, service_role;
revoke all on function private.get_own_community_access_row() from public, anon, authenticated, service_role;

-- RLS policy evaluation runs as the invoking role.
grant execute on function private.is_user_community_active() to authenticated;
-- Admin INVOKER RPC needs these to inspect other users / admin set.
grant execute on function private.user_has_admin_role(uuid) to authenticated;
grant execute on function private.count_admin_roles() to authenticated;
-- Public INVOKER RPC wrapper.
grant execute on function private.get_own_community_access_row() to authenticated;

-- =========================================================================
-- Drop public Task 15 DEFINER helpers (CASCADE removes dependent policies)
-- =========================================================================

drop function if exists public.is_user_banned(uuid) cascade;
drop function if exists public.is_user_suspended(uuid) cascade;
drop function if exists public.is_user_community_active(uuid) cascade;
drop function if exists public.is_user_active(uuid) cascade;
drop function if exists public.is_user_banned() cascade;
drop function if exists public.is_user_suspended() cascade;
drop function if exists public.is_user_community_active() cascade;
drop function if exists public.is_user_active() cascade;
drop function if exists public.user_has_admin_role(uuid) cascade;
drop function if exists public.count_admin_roles() cascade;
drop function if exists public._get_own_moderation_row() cascade;
-- Return type changes; must drop before recreate.
drop function if exists public.get_own_community_access();

-- =========================================================================
-- public.get_own_community_access() — SECURITY INVOKER thin wrapper
-- =========================================================================

create or replace function public.get_own_community_access()
returns table (
  status text,
  restricted boolean,
  suspended_until timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select r.status, r.restricted, r.suspended_until
  from private.get_own_community_access_row() r;
$$;

comment on function public.get_own_community_access() is
  'SECURITY INVOKER RPC: caller own safe community status only. No internal notes.';

revoke all on function public.get_own_community_access() from public;
revoke all on function public.get_own_community_access() from anon;
revoke all on function public.get_own_community_access() from service_role;
grant execute on function public.get_own_community_access() to authenticated;

-- =========================================================================
-- admin_set_user_moderation uses private admin helpers
-- =========================================================================

create or replace function public.admin_set_user_moderation(
  p_target_user_id uuid,
  p_action text,
  p_reason_code text,
  p_internal_note text,
  p_suspended_until timestamptz default null,
  p_request_id text default null
)
returns public.user_moderation_status
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_row public.user_moderation_status;
  v_prev jsonb := '{}'::jsonb;
  v_next jsonb;
  v_action_type text;
  v_new_status text;
  v_until timestamptz;
  v_admin_count integer;
begin
  if not public.is_admin_aal2() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_action not in ('warn', 'suspend', 'ban', 'reinstate') then
    raise exception 'invalid_action' using errcode = '22023';
  end if;

  if p_internal_note is null or char_length(btrim(p_internal_note)) < 3 then
    raise exception 'internal_note_required' using errcode = '22023';
  end if;

  if p_target_user_id is null or p_target_user_id = v_actor then
    raise exception 'cannot_moderate_self' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.profiles p where p.id = p_target_user_id
  ) then
    raise exception 'user_unavailable' using errcode = 'P0002';
  end if;

  if private.user_has_admin_role(p_target_user_id) then
    raise exception 'cannot_moderate_admin' using errcode = '42501';
  end if;

  v_admin_count := private.count_admin_roles();
  if v_admin_count < 1 then
    raise exception 'admin_protection' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'status', ums.status,
    'suspended_until', ums.suspended_until,
    'reason_code', ums.reason_code,
    'updated_by', ums.updated_by
  )
    into v_prev
  from public.user_moderation_status ums
  where ums.user_id = p_target_user_id;

  if p_action = 'warn' then
    v_action_type := 'user_warn';
    insert into public.user_moderation_status as ums (
      user_id, status, reason_code, internal_note, suspended_until, updated_by
    ) values (
      p_target_user_id, 'active',
      nullif(btrim(coalesce(p_reason_code, '')), ''),
      btrim(p_internal_note), null, v_actor
    )
    on conflict (user_id) do update
    set
      internal_note = excluded.internal_note,
      reason_code = coalesce(
        nullif(btrim(coalesce(p_reason_code, '')), ''),
        ums.reason_code
      ),
      updated_by = excluded.updated_by
    returning * into v_row;
  else
    if p_action = 'suspend' then
      if p_suspended_until is null or p_suspended_until <= now() then
        raise exception 'invalid_suspension_window' using errcode = '22023';
      end if;
      v_action_type := 'user_suspend';
      v_new_status := 'suspended';
      v_until := p_suspended_until;
    elsif p_action = 'ban' then
      v_action_type := 'user_ban';
      v_new_status := 'banned';
      v_until := null;
    else
      v_action_type := 'user_reinstate';
      v_new_status := 'active';
      v_until := null;
    end if;

    insert into public.user_moderation_status as ums (
      user_id, status, reason_code, internal_note, suspended_until, updated_by
    ) values (
      p_target_user_id, v_new_status,
      nullif(btrim(coalesce(p_reason_code, '')), ''),
      btrim(p_internal_note), v_until, v_actor
    )
    on conflict (user_id) do update
    set
      status = excluded.status,
      reason_code = excluded.reason_code,
      internal_note = excluded.internal_note,
      suspended_until = excluded.suspended_until,
      updated_by = excluded.updated_by
    returning * into v_row;
  end if;

  v_next := jsonb_build_object(
    'status', v_row.status,
    'suspended_until', v_row.suspended_until,
    'reason_code', v_row.reason_code,
    'updated_by', v_row.updated_by
  );

  insert into public.moderation_actions (
    actor_user_id, target_user_id, action_type, reason_code,
    internal_note, previous_state, resulting_state, request_id
  ) values (
    v_actor, p_target_user_id, v_action_type,
    nullif(btrim(coalesce(p_reason_code, '')), ''),
    btrim(p_internal_note),
    coalesce(v_prev, '{}'::jsonb), v_next,
    nullif(p_request_id, '')
  );

  return v_row;
end;
$$;

revoke all on function public.admin_set_user_moderation(
  uuid, text, text, text, timestamptz, text
) from public;
revoke all on function public.admin_set_user_moderation(
  uuid, text, text, text, timestamptz, text
) from anon;
grant execute on function public.admin_set_user_moderation(
  uuid, text, text, text, timestamptz, text
) to authenticated;

-- =========================================================================
-- Recreate RLS policies with private.is_user_community_active()
-- =========================================================================

drop policy if exists "comments_insert_own_published" on public.comments;
create policy "comments_insert_own_published"
  on public.comments for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select private.is_user_community_active())
    and status = 'visible'
    and moderation_reason is null
    and moderated_by is null
    and moderated_at is null
    and deleted_at is null
    and (
      (manga_id is not null and chapter_id is null and public.manga_is_published(manga_id))
      or (
        chapter_id is not null
        and manga_id is null
        and public.chapter_is_publicly_readable(chapter_id)
      )
    )
  );

drop policy if exists "comments_update_authenticated" on public.comments;
create policy "comments_update_authenticated"
  on public.comments for update to authenticated
  using (
    (
      user_id = (select auth.uid())
      and status = 'visible'
      and (select private.is_user_community_active())
    )
    or (select public.is_admin_aal2())
  )
  with check (
    (
      user_id = (select auth.uid())
      and (select private.is_user_community_active())
      and status in ('visible', 'deleted_by_user')
    )
    or (select public.is_admin_aal2())
  );

drop policy if exists "comment_reports_insert_own" on public.comment_reports;
create policy "comment_reports_insert_own"
  on public.comment_reports for insert to authenticated
  with check (
    reporter_user_id = (select auth.uid())
    and (select private.is_user_community_active())
    and status = 'open'
    and reviewed_by is null
    and reviewed_at is null
    and resolution_note is null
    and resolution_code is null
    and exists (
      select 1
      from public.comments c
      where c.id = comment_id
        and c.status = 'visible'
        and c.user_id is distinct from (select auth.uid())
        and (
          (c.manga_id is not null and public.manga_is_published(c.manga_id))
          or (
            c.chapter_id is not null
            and public.chapter_is_publicly_readable(c.chapter_id)
          )
        )
    )
  );

drop policy if exists "ratings_insert_own_published" on public.ratings;
create policy "ratings_insert_own_published"
  on public.ratings for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select private.is_user_community_active())
    and public.manga_is_published(manga_id)
  );

drop policy if exists "ratings_update_own" on public.ratings;
create policy "ratings_update_own"
  on public.ratings for update to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.is_user_community_active())
  )
  with check (
    user_id = (select auth.uid())
    and (select private.is_user_community_active())
    and public.manga_is_published(manga_id)
  );

drop policy if exists "ratings_delete_own" on public.ratings;
create policy "ratings_delete_own"
  on public.ratings for delete to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.is_user_community_active())
  );

drop policy if exists "bookmarks_insert_own_published" on public.bookmarks;
create policy "bookmarks_insert_own_published"
  on public.bookmarks for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select private.is_user_community_active())
    and public.manga_is_published(manga_id)
  );

drop policy if exists "bookmarks_delete_own" on public.bookmarks;
create policy "bookmarks_delete_own"
  on public.bookmarks for delete to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.is_user_community_active())
  );

drop policy if exists "reading_progress_insert_own_public" on public.reading_progress;
create policy "reading_progress_insert_own_public"
  on public.reading_progress for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select private.is_user_community_active())
    and public.chapter_is_publicly_readable(chapter_id)
  );

drop policy if exists "reading_progress_update_own" on public.reading_progress;
create policy "reading_progress_update_own"
  on public.reading_progress for update to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.is_user_community_active())
  )
  with check (
    user_id = (select auth.uid())
    and (select private.is_user_community_active())
    and public.chapter_is_publicly_readable(chapter_id)
  );

drop policy if exists "reading_progress_delete_own" on public.reading_progress;
create policy "reading_progress_delete_own"
  on public.reading_progress for delete to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.is_user_community_active())
  );
