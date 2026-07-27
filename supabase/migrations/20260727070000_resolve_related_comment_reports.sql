-- Task 15 follow-up: action all sibling open/reviewing reports when a comment
-- is hidden or removed. Forward-only. Do not auto-push.
--
-- Behaviour:
-- - hide/remove (direct or via resolve+comment_action): action every open/reviewing
--   report for the comment in the same transaction as the comment change.
-- - dismiss / resolve without comment action: only the selected report changes.
-- - restore: does not reopen previously actioned reports.
-- - One moderation_actions row per comment hide/remove (not per sibling report).

-- ---------------------------------------------------------------------------
-- Allow controlled resolution codes for sibling report closure
-- ---------------------------------------------------------------------------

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
      'comment_hidden',
      'comment_removed',
      'user_suspended',
      'user_banned',
      'duplicate',
      'other'
    )
  );

-- ---------------------------------------------------------------------------
-- Shared comment moderation + related-report resolution (DEFINER helper)
-- ---------------------------------------------------------------------------

create or replace function private.moderate_comment_core(
  p_comment_id uuid,
  p_action text,
  p_reason_code text,
  p_internal_note text,
  p_actor uuid,
  p_request_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.comments;
  v_prev jsonb;
  v_next jsonb;
  v_action_type text;
  v_new_status text;
  v_related integer := 0;
  v_report_resolution text;
begin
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
    v_report_resolution := 'comment_hidden';
  elsif p_action = 'restore' then
    v_new_status := 'visible';
    v_action_type := 'comment_restore';
    v_report_resolution := null;
  else
    v_new_status := 'removed_by_moderator';
    v_action_type := 'comment_remove';
    v_report_resolution := 'comment_removed';
  end if;

  update public.comments c
  set
    status = v_new_status,
    moderation_reason = nullif(btrim(p_reason_code), ''),
    moderated_by = case when v_new_status = 'visible' then null else p_actor end,
    moderated_at = case when v_new_status = 'visible' then null else now() end,
    deleted_at = case
      when v_new_status = 'removed_by_moderator' then coalesce(c.deleted_at, now())
      when v_new_status = 'visible' then null
      else c.deleted_at
    end
  where c.id = p_comment_id
  returning * into v_row;

  if v_report_resolution is not null then
    update public.comment_reports cr
    set
      status = 'actioned',
      reviewed_by = p_actor,
      reviewed_at = now(),
      resolution_code = v_report_resolution
    where cr.comment_id = p_comment_id
      and cr.status in ('open', 'reviewing');

    get diagnostics v_related = row_count;
  end if;

  v_next := jsonb_build_object(
    'status', v_row.status,
    'moderated_by', v_row.moderated_by,
    'moderated_at', v_row.moderated_at,
    'deleted_at', v_row.deleted_at,
    'related_reports_actioned', v_related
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
    p_actor,
    v_row.user_id,
    v_row.id,
    v_action_type,
    nullif(btrim(p_reason_code), ''),
    btrim(p_internal_note),
    v_prev,
    v_next,
    nullif(p_request_id, '')
  );

  return to_jsonb(v_row)
    || jsonb_build_object('related_reports_actioned', v_related);
end;
$$;

comment on function private.moderate_comment_core(uuid, text, text, text, uuid, text) is
  'DEFINER helper: comment hide/restore/remove plus sibling report resolution on hide/remove.';

revoke all on function private.moderate_comment_core(uuid, text, text, text, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function private.moderate_comment_core(uuid, text, text, text, uuid, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- admin_moderate_comment — returns comment JSON + related_reports_actioned
-- Return type changes from public.comments to jsonb; drop/recreate.
-- ---------------------------------------------------------------------------

drop function if exists public.admin_moderate_comment(uuid, text, text, text, text);

create or replace function public.admin_moderate_comment(
  p_comment_id uuid,
  p_action text,
  p_reason_code text,
  p_internal_note text,
  p_request_id text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if not public.is_admin_aal2() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return private.moderate_comment_core(
    p_comment_id,
    p_action,
    p_reason_code,
    p_internal_note,
    v_actor,
    p_request_id
  );
end;
$$;

revoke all on function public.admin_moderate_comment(uuid, text, text, text, text)
  from public;
revoke all on function public.admin_moderate_comment(uuid, text, text, text, text)
  from anon;
grant execute on function public.admin_moderate_comment(uuid, text, text, text, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- admin_resolve_comment_report — sibling reports only on hide/remove resolve
-- Return type changes from public.comment_reports to jsonb; drop/recreate.
-- ---------------------------------------------------------------------------

drop function if exists public.admin_resolve_comment_report(uuid, text, text, text, text, text);

create or replace function public.admin_resolve_comment_report(
  p_report_id uuid,
  p_action text,
  p_resolution_code text,
  p_internal_note text,
  p_comment_action text default null,
  p_request_id text default null
)
returns jsonb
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
  v_related integer := 0;
  v_moderation jsonb;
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
      v_moderation := private.moderate_comment_core(
        v_report.comment_id,
        p_comment_action,
        coalesce(p_resolution_code, 'other'),
        p_internal_note,
        v_actor,
        p_request_id
      );
      v_related := coalesce((v_moderation->>'related_reports_actioned')::integer, 0);

      update public.comment_reports r
      set resolution_note = btrim(p_internal_note)
      where r.id = p_report_id;

      select * into v_report
      from public.comment_reports r
      where r.id = p_report_id;

      return to_jsonb(v_report)
        || jsonb_build_object('related_reports_actioned', v_related);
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

  return to_jsonb(v_report)
    || jsonb_build_object('related_reports_actioned', v_related);
end;
$$;

revoke all on function public.admin_resolve_comment_report(uuid, text, text, text, text, text)
  from public;
revoke all on function public.admin_resolve_comment_report(uuid, text, text, text, text, text)
  from anon;
grant execute on function public.admin_resolve_comment_report(uuid, text, text, text, text, text)
  to authenticated;
