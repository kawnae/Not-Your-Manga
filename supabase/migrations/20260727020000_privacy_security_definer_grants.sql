-- Task 14 follow-up: clear Security Advisor SECURITY DEFINER execute warnings.
-- Forward-only. Do not auto-push.
--
-- Decisions:
-- A. submit_copyright_complaint — keep SECURITY DEFINER; revoke PUBLIC/anon/
--    authenticated; grant service_role only. Browser never calls it; TanStack
--    Start validates Turnstile then uses the server-only admin client.
-- B. admin_begin_account_deletion_assist — keep SECURITY DEFINER but revoke
--    PUBLIC/anon/authenticated with no API-role grant (deferred / inaccessible).
-- C. begin_own_account_deletion — convert to SECURITY INVOKER + own-row RLS
--    insert/update so auth.uid() ownership is enforced without elevated rights.
-- D. record_own_legal_consent — convert to SECURITY INVOKER; existing own-row
--    insert RLS already prevents cross-user consent recording.

-- ---------------------------------------------------------------------------
-- account_deletion_requests: own-row write policies for INVOKER begin RPC
-- ---------------------------------------------------------------------------

drop policy if exists "account_deletion_insert_own" on public.account_deletion_requests;
create policy "account_deletion_insert_own"
  on public.account_deletion_requests
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'in_progress'
  );

drop policy if exists "account_deletion_update_own_in_progress" on public.account_deletion_requests;
create policy "account_deletion_update_own_in_progress"
  on public.account_deletion_requests
  for update
  to authenticated
  using (
    user_id = (select auth.uid())
    and status = 'in_progress'
  )
  with check (
    user_id = (select auth.uid())
    and status = 'in_progress'
  );

revoke all on table public.account_deletion_requests from anon, authenticated;
grant select, insert, update on table public.account_deletion_requests to authenticated;

-- ---------------------------------------------------------------------------
-- D. record_own_legal_consent → SECURITY INVOKER
-- ---------------------------------------------------------------------------

create or replace function public.record_own_legal_consent(
  p_document_type text,
  p_document_version text,
  p_acquisition_context text,
  p_request_id text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '42501';
  end if;

  if p_document_type is distinct from 'terms'
     and p_document_type is distinct from 'privacy' then
    raise exception 'INVALID_DOCUMENT_TYPE' using errcode = '22023';
  end if;

  if p_document_version is null
     or char_length(p_document_version) < 1
     or char_length(p_document_version) > 32 then
    raise exception 'INVALID_DOCUMENT_VERSION' using errcode = '22023';
  end if;

  if p_acquisition_context is distinct from 'signup'
     and p_acquisition_context is distinct from 'onboarding'
     and p_acquisition_context is distinct from 'reconsent' then
    raise exception 'INVALID_ACQUISITION_CONTEXT' using errcode = '22023';
  end if;

  insert into public.legal_consent_records (
    user_id,
    document_type,
    document_version,
    acquisition_context,
    request_id
  ) values (
    v_uid,
    p_document_type,
    p_document_version,
    p_acquisition_context,
    nullif(p_request_id, '')
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.record_own_legal_consent(text, text, text, text)
  from public;
revoke all on function public.record_own_legal_consent(text, text, text, text)
  from anon;
revoke all on function public.record_own_legal_consent(text, text, text, text)
  from authenticated;
grant execute on function public.record_own_legal_consent(text, text, text, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- C. begin_own_account_deletion → SECURITY INVOKER + own-row RLS
-- ---------------------------------------------------------------------------

create or replace function public.begin_own_account_deletion(
  p_request_id text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
  v_existing uuid;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '42501';
  end if;

  if exists (
    select 1
    from public.user_roles ur
    where ur.user_id = v_uid
      and ur.role = 'admin'
  ) then
    raise exception 'ADMIN_ACCOUNT_DELETION_BLOCKED' using errcode = '42501';
  end if;

  select adr.id into v_existing
  from public.account_deletion_requests adr
  where adr.user_id = v_uid
    and adr.status = 'in_progress'
  order by adr.created_at desc
  limit 1;

  if v_existing is not null then
    update public.account_deletion_requests
    set updated_at = pg_catalog.now(),
        request_id = coalesce(nullif(p_request_id, ''), request_id)
    where id = v_existing
      and user_id = v_uid
      and status = 'in_progress';
    return v_existing;
  end if;

  insert into public.account_deletion_requests (
    user_id,
    status,
    request_id
  ) values (
    v_uid,
    'in_progress',
    nullif(p_request_id, '')
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.begin_own_account_deletion(text) from public;
revoke all on function public.begin_own_account_deletion(text) from anon;
revoke all on function public.begin_own_account_deletion(text) from authenticated;
grant execute on function public.begin_own_account_deletion(text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- B. admin_begin_account_deletion_assist — inaccessible to API roles
-- ---------------------------------------------------------------------------

revoke all on function public.admin_begin_account_deletion_assist(uuid, text)
  from public;
revoke all on function public.admin_begin_account_deletion_assist(uuid, text)
  from anon;
revoke all on function public.admin_begin_account_deletion_assist(uuid, text)
  from authenticated;
-- Intentionally no grant to service_role / authenticated: deferred controlled
-- process must not be callable from the browser PostgREST surface.

-- ---------------------------------------------------------------------------
-- A. submit_copyright_complaint — service_role only
-- ---------------------------------------------------------------------------

revoke all on function public.submit_copyright_complaint(
  text, text, text, text, text, boolean, boolean, text
) from public;
revoke all on function public.submit_copyright_complaint(
  text, text, text, text, text, boolean, boolean, text
) from anon;
revoke all on function public.submit_copyright_complaint(
  text, text, text, text, text, boolean, boolean, text
) from authenticated;
grant execute on function public.submit_copyright_complaint(
  text, text, text, text, text, boolean, boolean, text
) to service_role;

comment on function public.submit_copyright_complaint(
  text, text, text, text, text, boolean, boolean, text
) is
  'SECURITY DEFINER copyright intake. Callable only by service_role after TanStack Start Turnstile/validation. Not granted to anon/authenticated.';

comment on table public.copyright_complaints is
  'Copyright complaint intake. No browser select/update/execute. Insert via service_role RPC from the server-only admin client.';

-- Keep completion marker server-only; explicit service_role grant for clarity.
revoke all on function public.mark_account_deletion_completed(uuid)
  from public;
revoke all on function public.mark_account_deletion_completed(uuid)
  from anon;
revoke all on function public.mark_account_deletion_completed(uuid)
  from authenticated;
grant execute on function public.mark_account_deletion_completed(uuid)
  to service_role;
