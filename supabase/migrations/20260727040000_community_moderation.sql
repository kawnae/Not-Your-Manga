-- Task 15: community comments lifecycle, reporting, user sanctions, audit log.
-- Forward-only. Do not auto-push.
-- Preserves existing comments/comment_reports foundations; extends statuses and
-- adds user_moderation_status + moderation_actions with RLS + INVOKER RPCs.

-- ---------------------------------------------------------------------------
-- Comment lifecycle: statuses + soft-delete timestamp + body length
-- ---------------------------------------------------------------------------

alter table public.comments
  add column if not exists deleted_at timestamptz;

update public.comments
set status = 'removed_by_moderator'
where status = 'removed';

alter table public.comments
  drop constraint if exists comments_status_supported;

alter table public.comments
  add constraint comments_status_supported check (
    status in (
      'visible',
      'hidden',
      'deleted_by_user',
      'removed_by_moderator'
    )
  );

alter table public.comments
  drop constraint if exists comments_body_length;

alter table public.comments
  add constraint comments_body_length check (
    char_length(btrim(body)) between 1 and 2000
  );

comment on column public.comments.deleted_at is
  'Set when status becomes deleted_by_user or removed_by_moderator.';

-- Allow owners to soft-delete (visible -> deleted_by_user) without touching
-- moderation fields. Admins still use is_admin_aal2().
create or replace function public.protect_comment_moderation_fields()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if public.is_admin_aal2() then
    if new.status in ('deleted_by_user', 'removed_by_moderator')
       and new.deleted_at is null then
      new.deleted_at := now();
    end if;
    if new.status = 'visible' then
      new.deleted_at := null;
    end if;
    return new;
  end if;

  -- Soft-delete own visible comment.
  if new.user_id = old.user_id
    and old.status = 'visible'
    and new.status = 'deleted_by_user'
    and new.manga_id is not distinct from old.manga_id
    and new.chapter_id is not distinct from old.chapter_id
    and new.moderation_reason is not distinct from old.moderation_reason
    and new.moderated_by is not distinct from old.moderated_by
    and new.moderated_at is not distinct from old.moderated_at
    and new.body is not distinct from old.body
    and new.is_spoiler is not distinct from old.is_spoiler
  then
    new.deleted_at := coalesce(new.deleted_at, now());
    return new;
  end if;

  if new.user_id is distinct from old.user_id
    or new.manga_id is distinct from old.manga_id
    or new.chapter_id is distinct from old.chapter_id
    or new.status is distinct from old.status
    or new.moderation_reason is distinct from old.moderation_reason
    or new.moderated_by is distinct from old.moderated_by
    or new.moderated_at is distinct from old.moderated_at
    or new.deleted_at is distinct from old.deleted_at
  then
    raise exception 'COMMENT_MODERATION_LOCKED'
      using errcode = '42501';
  end if;

  if old.status is distinct from 'visible' then
    raise exception 'COMMENT_NOT_EDITABLE'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

comment on function public.protect_comment_moderation_fields() is
  'Owners may edit body/is_spoiler on visible comments or soft-delete to deleted_by_user. Only AAL2 admins change moderation fields.';

-- ---------------------------------------------------------------------------
-- Report reason/status lifecycle
-- ---------------------------------------------------------------------------

update public.comment_reports
set reason = case reason
  when 'hate_speech' then 'hate_or_abuse'
  when 'violence' then 'violence_or_threat'
  when 'illegal_content' then 'other'
  when 'spoiler' then 'other'
  else reason
end
where reason in ('hate_speech', 'violence', 'illegal_content', 'spoiler');

update public.comment_reports
set status = 'reviewing'
where status = 'reviewed';

alter table public.comment_reports
  drop constraint if exists comment_reports_reason_supported;

alter table public.comment_reports
  add constraint comment_reports_reason_supported check (
    reason in (
      'spam',
      'harassment',
      'hate_or_abuse',
      'sexual_content',
      'violence_or_threat',
      'personal_information',
      'copyright',
      'other'
    )
  );

alter table public.comment_reports
  drop constraint if exists comment_reports_status_supported;

alter table public.comment_reports
  add constraint comment_reports_status_supported check (
    status in ('open', 'reviewing', 'actioned', 'dismissed')
  );

alter table public.comment_reports
  drop constraint if exists comment_reports_one_per_user;

create unique index if not exists comment_reports_open_unique
  on public.comment_reports (comment_id, reporter_user_id, reason)
  where status in ('open', 'reviewing');

alter table public.comment_reports
  add column if not exists resolution_code text;

alter table public.comment_reports
  drop constraint if exists comment_reports_resolution_code_supported;

alter table public.comment_reports
  add constraint comment_reports_resolution_code_supported check (
    resolution_code is null
    or resolution_code in (
      'no_violation',
      'warning_issued',
      'content_hidden',
      'content_removed',
      'user_suspended',
      'user_banned',
      'duplicate',
      'other'
    )
  );

-- ---------------------------------------------------------------------------
-- User moderation status (product source of truth; Auth ban is secondary)
-- ---------------------------------------------------------------------------

create table if not exists public.user_moderation_status (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  status text not null default 'active',
  reason_code text,
  internal_note text,
  suspended_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  constraint user_moderation_status_supported check (
    status in ('active', 'suspended', 'banned')
  ),
  constraint user_moderation_status_reason_length check (
    reason_code is null or char_length(reason_code) <= 64
  ),
  constraint user_moderation_status_note_length check (
    internal_note is null or char_length(internal_note) <= 2000
  ),
  constraint user_moderation_status_suspend_coherence check (
    (status = 'suspended' and suspended_until is not null)
    or (status <> 'suspended' and suspended_until is null)
  )
);

comment on table public.user_moderation_status is
  'Trusted community sanction state. Expired suspensions are treated as inactive without requiring a scheduled job.';

create index if not exists user_moderation_status_status_idx
  on public.user_moderation_status (status);
create index if not exists user_moderation_status_suspended_until_idx
  on public.user_moderation_status (suspended_until)
  where status = 'suspended';

drop trigger if exists user_moderation_status_set_updated_at
  on public.user_moderation_status;
create trigger user_moderation_status_set_updated_at
  before update on public.user_moderation_status
  for each row
  execute function public.set_updated_at();

alter table public.user_moderation_status enable row level security;
alter table public.user_moderation_status force row level security;

revoke all on table public.user_moderation_status from public, anon, authenticated;
grant select on table public.user_moderation_status to authenticated;

drop policy if exists "user_moderation_status_select_admin"
  on public.user_moderation_status;
create policy "user_moderation_status_select_admin"
  on public.user_moderation_status
  for select
  to authenticated
  using ((select public.is_admin_aal2()));

-- No direct insert/update/delete for API roles — mutations go through RPCs.

-- ---------------------------------------------------------------------------
-- Append-only moderation audit log
-- ---------------------------------------------------------------------------

create table if not exists public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references public.profiles (id) on delete restrict,
  target_user_id uuid references public.profiles (id) on delete set null,
  target_comment_id uuid references public.comments (id) on delete set null,
  target_report_id uuid references public.comment_reports (id) on delete set null,
  action_type text not null,
  reason_code text,
  internal_note text,
  previous_state jsonb not null default '{}'::jsonb,
  resulting_state jsonb not null default '{}'::jsonb,
  request_id text,
  created_at timestamptz not null default now(),
  constraint moderation_actions_action_type_supported check (
    action_type in (
      'comment_hide',
      'comment_restore',
      'comment_remove',
      'report_start_review',
      'report_dismiss',
      'report_resolve',
      'user_warn',
      'user_suspend',
      'user_ban',
      'user_reinstate'
    )
  ),
  constraint moderation_actions_reason_length check (
    reason_code is null or char_length(reason_code) <= 64
  ),
  constraint moderation_actions_note_length check (
    internal_note is null or char_length(internal_note) <= 2000
  ),
  constraint moderation_actions_request_id_length check (
    request_id is null or char_length(request_id) <= 128
  )
);

comment on table public.moderation_actions is
  'Append-only moderation audit trail. Not a compliance-grade immutable ledger.';

create index if not exists moderation_actions_created_at_idx
  on public.moderation_actions (created_at desc);
create index if not exists moderation_actions_actor_idx
  on public.moderation_actions (actor_user_id, created_at desc);
create index if not exists moderation_actions_target_user_idx
  on public.moderation_actions (target_user_id, created_at desc)
  where target_user_id is not null;
create index if not exists moderation_actions_target_comment_idx
  on public.moderation_actions (target_comment_id, created_at desc)
  where target_comment_id is not null;
create index if not exists moderation_actions_action_type_idx
  on public.moderation_actions (action_type);

alter table public.moderation_actions enable row level security;
alter table public.moderation_actions force row level security;

revoke all on table public.moderation_actions from public, anon, authenticated;
grant select on table public.moderation_actions to authenticated;
-- Inserts only via SECURITY INVOKER RPCs running as the admin principal.

drop policy if exists "moderation_actions_select_admin" on public.moderation_actions;
create policy "moderation_actions_select_admin"
  on public.moderation_actions
  for select
  to authenticated
  using ((select public.is_admin_aal2()));

drop policy if exists "moderation_actions_insert_admin" on public.moderation_actions;
create policy "moderation_actions_insert_admin"
  on public.moderation_actions
  for insert
  to authenticated
  with check (
    (select public.is_admin_aal2())
    and actor_user_id = (select auth.uid())
  );

-- Block updates/deletes for API roles (no policies + no grants).

-- ---------------------------------------------------------------------------
-- Community activity helpers
-- ---------------------------------------------------------------------------

-- SECURITY DEFINER: called from RLS for ordinary users who cannot SELECT
-- user_moderation_status. Locked search_path; no internal fields returned.
-- Trusted role lookup for *other* users (RLS on user_roles is own-row only).
create or replace function public.user_has_admin_role(p_user_id uuid)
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

comment on function public.user_has_admin_role(uuid) is
  'SECURITY DEFINER helper to inspect trusted admin role for a target user. Ignores user_metadata.';

revoke all on function public.user_has_admin_role(uuid) from public;
revoke all on function public.user_has_admin_role(uuid) from anon;
grant execute on function public.user_has_admin_role(uuid) to authenticated;

create or replace function public.count_admin_roles()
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

revoke all on function public.count_admin_roles() from public;
revoke all on function public.count_admin_roles() from anon;
grant execute on function public.count_admin_roles() to authenticated;

create or replace function public.is_user_banned(p_user_id uuid default auth.uid())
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

create or replace function public.is_user_suspended(p_user_id uuid default auth.uid())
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

create or replace function public.is_user_community_active(
  p_user_id uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_user_id is not null
    and not public.is_user_banned(p_user_id)
    and not public.is_user_suspended(p_user_id);
$$;

create or replace function public.is_user_active(p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  -- Product alias: not banned. Suspended users remain "active" for privacy rights.
  select
    p_user_id is not null
    and not public.is_user_banned(p_user_id);
$$;

comment on function public.is_user_community_active(uuid) is
  'True when the user may create/edit comments, report, rate, bookmark, or write progress.';

revoke all on function public.is_user_banned(uuid) from public;
revoke all on function public.is_user_banned(uuid) from anon;
grant execute on function public.is_user_banned(uuid) to authenticated;

revoke all on function public.is_user_suspended(uuid) from public;
revoke all on function public.is_user_suspended(uuid) from anon;
grant execute on function public.is_user_suspended(uuid) to authenticated;

revoke all on function public.is_user_community_active(uuid) from public;
revoke all on function public.is_user_community_active(uuid) from anon;
grant execute on function public.is_user_community_active(uuid) to authenticated;

revoke all on function public.is_user_active(uuid) from public;
revoke all on function public.is_user_active(uuid) from anon;
grant execute on function public.is_user_active(uuid) to authenticated;

-- Safe self-facing summary (no internal notes / reason codes).
create or replace function public.get_own_community_access()
returns table (
  status text,
  suspended_until timestamptz,
  is_community_active boolean,
  is_banned boolean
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

  if v_status is null then
    status := 'active';
    suspended_until := null;
    is_community_active := true;
    is_banned := false;
    return next;
    return;
  end if;

  if v_status = 'suspended' and (v_until is null or v_until <= now()) then
    status := 'active';
    suspended_until := null;
    is_community_active := true;
    is_banned := false;
    return next;
    return;
  end if;

  status := v_status;
  suspended_until := v_until;
  is_banned := v_status = 'banned';
  is_community_active := public.is_user_community_active(v_uid);
  return next;
end;
$$;

revoke all on function public.get_own_community_access() from public;
revoke all on function public.get_own_community_access() from anon;
grant execute on function public.get_own_community_access() to authenticated;

-- ---------------------------------------------------------------------------
-- Enforce community activity on write policies
-- ---------------------------------------------------------------------------

drop policy if exists "comments_insert_own_published" on public.comments;
create policy "comments_insert_own_published"
  on public.comments for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select public.is_user_community_active())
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
      and (select public.is_user_community_active())
    )
    or (select public.is_admin_aal2())
  )
  with check (
    (
      user_id = (select auth.uid())
      and (select public.is_user_community_active())
      and status in ('visible', 'deleted_by_user')
    )
    or (select public.is_admin_aal2())
  );

drop policy if exists "comment_reports_insert_own" on public.comment_reports;
create policy "comment_reports_insert_own"
  on public.comment_reports for insert to authenticated
  with check (
    reporter_user_id = (select auth.uid())
    and (select public.is_user_community_active())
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
    and (select public.is_user_community_active())
    and public.manga_is_published(manga_id)
  );

drop policy if exists "ratings_update_own" on public.ratings;
create policy "ratings_update_own"
  on public.ratings for update to authenticated
  using (
    user_id = (select auth.uid())
    and (select public.is_user_community_active())
  )
  with check (
    user_id = (select auth.uid())
    and (select public.is_user_community_active())
    and public.manga_is_published(manga_id)
  );

drop policy if exists "ratings_delete_own" on public.ratings;
create policy "ratings_delete_own"
  on public.ratings for delete to authenticated
  using (
    user_id = (select auth.uid())
    and (select public.is_user_community_active())
  );

drop policy if exists "bookmarks_insert_own_published" on public.bookmarks;
create policy "bookmarks_insert_own_published"
  on public.bookmarks for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select public.is_user_community_active())
    and public.manga_is_published(manga_id)
  );

drop policy if exists "bookmarks_delete_own" on public.bookmarks;
create policy "bookmarks_delete_own"
  on public.bookmarks for delete to authenticated
  using (
    user_id = (select auth.uid())
    and (select public.is_user_community_active())
  );

drop policy if exists "reading_progress_insert_own_public" on public.reading_progress;
create policy "reading_progress_insert_own_public"
  on public.reading_progress for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select public.is_user_community_active())
    and public.chapter_is_publicly_readable(chapter_id)
  );

drop policy if exists "reading_progress_update_own" on public.reading_progress;
create policy "reading_progress_update_own"
  on public.reading_progress for update to authenticated
  using (
    user_id = (select auth.uid())
    and (select public.is_user_community_active())
  )
  with check (
    user_id = (select auth.uid())
    and (select public.is_user_community_active())
    and public.chapter_is_publicly_readable(chapter_id)
  );

drop policy if exists "reading_progress_delete_own" on public.reading_progress;
create policy "reading_progress_delete_own"
  on public.reading_progress for delete to authenticated
  using (
    user_id = (select auth.uid())
    and (select public.is_user_community_active())
  );

-- ---------------------------------------------------------------------------
-- Admin moderation RPCs (SECURITY INVOKER + is_admin_aal2)
-- ---------------------------------------------------------------------------

create or replace function public.admin_moderate_comment(
  p_comment_id uuid,
  p_action text,
  p_reason_code text,
  p_internal_note text,
  p_request_id text default null
)
returns public.comments
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_row public.comments;
  v_prev jsonb;
  v_next jsonb;
  v_action_type text;
  v_new_status text;
begin
  if not public.is_admin_aal2() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_action not in ('hide', 'restore', 'remove') then
    raise exception 'invalid_action' using errcode = '22023';
  end if;

  if p_internal_note is null or char_length(btrim(p_internal_note)) < 3 then
    raise exception 'internal_note_required' using errcode = '22023';
  end if;

  select * into v_row
  from public.comments c
  where c.id = p_comment_id
  for update;

  if not found then
    raise exception 'comment_unavailable' using errcode = 'P0002';
  end if;

  v_prev := jsonb_build_object(
    'status', v_row.status,
    'moderated_by', v_row.moderated_by,
    'moderated_at', v_row.moderated_at,
    'deleted_at', v_row.deleted_at
  );

  if p_action = 'hide' then
    v_new_status := 'hidden';
    v_action_type := 'comment_hide';
  elsif p_action = 'restore' then
    v_new_status := 'visible';
    v_action_type := 'comment_restore';
  else
    v_new_status := 'removed_by_moderator';
    v_action_type := 'comment_remove';
  end if;

  update public.comments c
  set
    status = v_new_status,
    moderation_reason = nullif(btrim(p_reason_code), ''),
    moderated_by = case when v_new_status = 'visible' then null else v_actor end,
    moderated_at = case when v_new_status = 'visible' then null else now() end,
    deleted_at = case
      when v_new_status = 'removed_by_moderator' then coalesce(c.deleted_at, now())
      when v_new_status = 'visible' then null
      else c.deleted_at
    end
  where c.id = p_comment_id
  returning * into v_row;

  v_next := jsonb_build_object(
    'status', v_row.status,
    'moderated_by', v_row.moderated_by,
    'moderated_at', v_row.moderated_at,
    'deleted_at', v_row.deleted_at
  );

  insert into public.moderation_actions (
    actor_user_id,
    target_user_id,
    target_comment_id,
    action_type,
    reason_code,
    internal_note,
    previous_state,
    resulting_state,
    request_id
  ) values (
    v_actor,
    v_row.user_id,
    v_row.id,
    v_action_type,
    nullif(btrim(p_reason_code), ''),
    btrim(p_internal_note),
    v_prev,
    v_next,
    nullif(p_request_id, '')
  );

  return v_row;
end;
$$;

revoke all on function public.admin_moderate_comment(uuid, text, text, text, text)
  from public;
revoke all on function public.admin_moderate_comment(uuid, text, text, text, text)
  from anon;
grant execute on function public.admin_moderate_comment(uuid, text, text, text, text)
  to authenticated;

create or replace function public.admin_resolve_comment_report(
  p_report_id uuid,
  p_action text,
  p_resolution_code text,
  p_internal_note text,
  p_comment_action text default null,
  p_request_id text default null
)
returns public.comment_reports
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_report public.comment_reports;
  v_prev jsonb;
  v_next jsonb;
  v_action_type text;
  v_new_status text;
begin
  if not public.is_admin_aal2() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_action not in ('start_review', 'dismiss', 'resolve') then
    raise exception 'invalid_action' using errcode = '22023';
  end if;

  if p_internal_note is null or char_length(btrim(p_internal_note)) < 3 then
    raise exception 'internal_note_required' using errcode = '22023';
  end if;

  select * into v_report
  from public.comment_reports r
  where r.id = p_report_id
  for update;

  if not found then
    raise exception 'report_unavailable' using errcode = 'P0002';
  end if;

  v_prev := jsonb_build_object(
    'status', v_report.status,
    'resolution_code', v_report.resolution_code,
    'reviewed_by', v_report.reviewed_by
  );

  if p_action = 'start_review' then
    v_new_status := 'reviewing';
    v_action_type := 'report_start_review';
  elsif p_action = 'dismiss' then
    v_new_status := 'dismissed';
    v_action_type := 'report_dismiss';
  else
    v_new_status := 'actioned';
    v_action_type := 'report_resolve';
    if p_comment_action in ('hide', 'remove') then
      perform public.admin_moderate_comment(
        v_report.comment_id,
        p_comment_action,
        coalesce(p_resolution_code, 'other'),
        p_internal_note,
        p_request_id
      );
    end if;
  end if;

  update public.comment_reports r
  set
    status = v_new_status,
    reviewed_by = v_actor,
    reviewed_at = now(),
    resolution_code = nullif(btrim(coalesce(p_resolution_code, '')), ''),
    resolution_note = btrim(p_internal_note)
  where r.id = p_report_id
  returning * into v_report;

  v_next := jsonb_build_object(
    'status', v_report.status,
    'resolution_code', v_report.resolution_code,
    'reviewed_by', v_report.reviewed_by
  );

  insert into public.moderation_actions (
    actor_user_id,
    target_comment_id,
    target_report_id,
    action_type,
    reason_code,
    internal_note,
    previous_state,
    resulting_state,
    request_id
  ) values (
    v_actor,
    v_report.comment_id,
    v_report.id,
    v_action_type,
    nullif(btrim(coalesce(p_resolution_code, '')), ''),
    btrim(p_internal_note),
    v_prev,
    v_next,
    nullif(p_request_id, '')
  );

  return v_report;
end;
$$;

revoke all on function public.admin_resolve_comment_report(uuid, text, text, text, text, text)
  from public;
revoke all on function public.admin_resolve_comment_report(uuid, text, text, text, text, text)
  from anon;
grant execute on function public.admin_resolve_comment_report(uuid, text, text, text, text, text)
  to authenticated;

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

  if public.user_has_admin_role(p_target_user_id) then
    raise exception 'cannot_moderate_admin' using errcode = '42501';
  end if;

  v_admin_count := public.count_admin_roles();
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
    -- Audit-only: ensure a row exists but do not change sanction status.
    insert into public.user_moderation_status as ums (
      user_id,
      status,
      reason_code,
      internal_note,
      suspended_until,
      updated_by
    ) values (
      p_target_user_id,
      'active',
      nullif(btrim(coalesce(p_reason_code, '')), ''),
      btrim(p_internal_note),
      null,
      v_actor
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
      user_id,
      status,
      reason_code,
      internal_note,
      suspended_until,
      updated_by
    ) values (
      p_target_user_id,
      v_new_status,
      nullif(btrim(coalesce(p_reason_code, '')), ''),
      btrim(p_internal_note),
      v_until,
      v_actor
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
    actor_user_id,
    target_user_id,
    action_type,
    reason_code,
    internal_note,
    previous_state,
    resulting_state,
    request_id
  ) values (
    v_actor,
    p_target_user_id,
    v_action_type,
    nullif(btrim(coalesce(p_reason_code, '')), ''),
    btrim(p_internal_note),
    coalesce(v_prev, '{}'::jsonb),
    v_next,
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

-- Grant INSERT for moderation_actions only via policy (admin actor).
grant insert on table public.moderation_actions to authenticated;

-- user_moderation_status mutations via RPC need INSERT/UPDATE for the admin role.
grant insert, update on table public.user_moderation_status to authenticated;

drop policy if exists "user_moderation_status_insert_admin"
  on public.user_moderation_status;
create policy "user_moderation_status_insert_admin"
  on public.user_moderation_status
  for insert
  to authenticated
  with check ((select public.is_admin_aal2()));

drop policy if exists "user_moderation_status_update_admin"
  on public.user_moderation_status;
create policy "user_moderation_status_update_admin"
  on public.user_moderation_status
  for update
  to authenticated
  using ((select public.is_admin_aal2()))
  with check ((select public.is_admin_aal2()));
