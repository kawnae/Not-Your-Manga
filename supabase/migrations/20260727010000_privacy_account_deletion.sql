-- Task 14: legal consent, account-deletion requests, copyright intake.
-- Forward-only. Do not auto-push this migration.
-- Catalogue content (manga/chapters/media) is not deleted by account deletion;
-- existing FKs set created_by / uploaded_by to null when a profile is removed.

-- ---------------------------------------------------------------------------
-- Reserved usernames for new legal routes
-- ---------------------------------------------------------------------------

create or replace function public.is_reserved_username(candidate text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.lower(candidate) in (
    'about',
    'account',
    'admin',
    'administrator',
    'api',
    'auth',
    'callback',
    'cookies',
    'copyright',
    'delete',
    'help',
    'legal',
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
    'privacy',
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
    'terms',
    'undefined',
    'user',
    'username',
    'www'
  );
$$;

-- ---------------------------------------------------------------------------
-- Legal consent (append-only for ordinary users)
-- user_id SET NULL on Auth delete so acceptance evidence can be retained
-- without linking to a live account identity.
-- ---------------------------------------------------------------------------

create table if not exists public.legal_consent_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  document_type text not null,
  document_version text not null,
  accepted_at timestamptz not null default now(),
  acquisition_context text not null,
  request_id text,
  constraint legal_consent_document_type_check check (
    document_type in ('terms', 'privacy')
  ),
  constraint legal_consent_document_version_check check (
    char_length(document_version) between 1 and 32
  ),
  constraint legal_consent_acquisition_context_check check (
    acquisition_context in ('signup', 'onboarding', 'reconsent')
  ),
  constraint legal_consent_request_id_check check (
    request_id is null or char_length(request_id) <= 64
  )
);

comment on table public.legal_consent_records is
  'Append-only legal acceptance records. Ordinary users insert own rows only; no client update/delete.';

create index if not exists legal_consent_records_user_id_idx
  on public.legal_consent_records (user_id)
  where user_id is not null;

create index if not exists legal_consent_records_accepted_at_idx
  on public.legal_consent_records (accepted_at desc);

alter table public.legal_consent_records enable row level security;

drop policy if exists "legal_consent_select_own" on public.legal_consent_records;
create policy "legal_consent_select_own"
  on public.legal_consent_records
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "legal_consent_insert_own" on public.legal_consent_records;
create policy "legal_consent_insert_own"
  on public.legal_consent_records
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

-- No update/delete policies for authenticated/anon.
revoke all on table public.legal_consent_records from anon, authenticated;
grant select, insert on table public.legal_consent_records to authenticated;

-- ---------------------------------------------------------------------------
-- Account deletion requests (operational metadata; no email/username)
-- Survives Auth deletion via ON DELETE SET NULL for retry/audit.
-- ---------------------------------------------------------------------------

create table if not exists public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  status text not null default 'in_progress',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  request_id text,
  constraint account_deletion_status_check check (
    status in ('in_progress', 'completed', 'failed')
  ),
  constraint account_deletion_request_id_check check (
    request_id is null or char_length(request_id) <= 64
  )
);

comment on table public.account_deletion_requests is
  'Account deletion lifecycle markers. No PII. Ordinary users may select their own open rows only.';

create index if not exists account_deletion_requests_user_id_idx
  on public.account_deletion_requests (user_id)
  where user_id is not null;

create index if not exists account_deletion_requests_status_idx
  on public.account_deletion_requests (status);

alter table public.account_deletion_requests enable row level security;

drop policy if exists "account_deletion_select_own" on public.account_deletion_requests;
create policy "account_deletion_select_own"
  on public.account_deletion_requests
  for select
  to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.account_deletion_requests from anon, authenticated;
grant select on table public.account_deletion_requests to authenticated;

-- ---------------------------------------------------------------------------
-- Copyright complaint intake (no public read; insert via SECURITY DEFINER RPC)
-- ---------------------------------------------------------------------------

create table if not exists public.copyright_complaints (
  id uuid primary key default gen_random_uuid(),
  complainant_name text not null,
  contact_email text not null,
  copyrighted_work text not null,
  infringing_material text not null,
  material_url text not null,
  good_faith_statement boolean not null,
  authority_statement boolean not null,
  status text not null default 'received',
  created_at timestamptz not null default now(),
  request_id text,
  constraint copyright_complaints_name_len check (
    char_length(complainant_name) between 1 and 120
  ),
  constraint copyright_complaints_email_len check (
    char_length(contact_email) between 3 and 254
  ),
  constraint copyright_complaints_work_len check (
    char_length(copyrighted_work) between 1 and 2000
  ),
  constraint copyright_complaints_material_len check (
    char_length(infringing_material) between 1 and 2000
  ),
  constraint copyright_complaints_url_len check (
    char_length(material_url) between 1 and 2048
  ),
  constraint copyright_complaints_status_check check (
    status in ('received', 'under_review', 'resolved', 'rejected')
  ),
  constraint copyright_complaints_statements_true check (
    good_faith_statement is true
    and authority_statement is true
  ),
  constraint copyright_complaints_request_id_check check (
    request_id is null or char_length(request_id) <= 64
  )
);

comment on table public.copyright_complaints is
  'Copyright complaint intake. No browser select/update. Insert only via submit_copyright_complaint RPC.';

alter table public.copyright_complaints enable row level security;

-- Intentionally no policies for anon/authenticated — access via SECURITY DEFINER RPC only.
revoke all on table public.copyright_complaints from anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPC: record own legal consent
-- ---------------------------------------------------------------------------

create or replace function public.record_own_legal_consent(
  p_document_type text,
  p_document_version text,
  p_acquisition_context text,
  p_request_id text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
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
  from public, anon;
grant execute on function public.record_own_legal_consent(text, text, text, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: begin own account deletion (blocks administrators)
-- Does not delete Auth users or catalogue content. Application deletes Auth
-- via the server-only admin client after this marker is written.
-- ---------------------------------------------------------------------------

create or replace function public.begin_own_account_deletion(
  p_request_id text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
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
    set updated_at = now(),
        request_id = coalesce(nullif(p_request_id, ''), request_id)
    where id = v_existing;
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

revoke all on function public.begin_own_account_deletion(text)
  from public, anon;
grant execute on function public.begin_own_account_deletion(text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: mark deletion completed (service_role / postgres only)
-- ---------------------------------------------------------------------------

create or replace function public.mark_account_deletion_completed(
  p_request_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.account_deletion_requests
  set status = 'completed',
      completed_at = coalesce(completed_at, now()),
      updated_at = now()
  where id = p_request_id
    and status is distinct from 'completed';
end;
$$;

revoke all on function public.mark_account_deletion_completed(uuid)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPC: AAL2 admin-assisted deletion marker (controlled process; no Auth delete)
-- ---------------------------------------------------------------------------

create or replace function public.admin_begin_account_deletion_assist(
  p_target_user_id uuid,
  p_request_id text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '42501';
  end if;

  if not public.is_admin_aal2() then
    raise exception 'AAL2_REQUIRED' using errcode = '42501';
  end if;

  if p_target_user_id is null then
    raise exception 'INVALID_TARGET' using errcode = '22023';
  end if;

  if p_target_user_id = v_uid then
    raise exception 'ADMIN_SELF_ASSIST_FORBIDDEN' using errcode = '42501';
  end if;

  if exists (
    select 1
    from public.user_roles ur
    where ur.user_id = p_target_user_id
      and ur.role = 'admin'
  ) then
    raise exception 'ADMIN_TARGET_FORBIDDEN' using errcode = '42501';
  end if;

  insert into public.account_deletion_requests (
    user_id,
    status,
    request_id
  ) values (
    p_target_user_id,
    'in_progress',
    nullif(p_request_id, '')
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.admin_begin_account_deletion_assist(uuid, text)
  from public, anon, authenticated;
grant execute on function public.admin_begin_account_deletion_assist(uuid, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: submit copyright complaint (anon + authenticated; no public read-back)
-- ---------------------------------------------------------------------------

create or replace function public.submit_copyright_complaint(
  p_complainant_name text,
  p_contact_email text,
  p_copyrighted_work text,
  p_infringing_material text,
  p_material_url text,
  p_good_faith boolean,
  p_authority boolean,
  p_request_id text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_email text := lower(trim(coalesce(p_contact_email, '')));
begin
  if p_good_faith is not true or p_authority is not true then
    raise exception 'STATEMENTS_REQUIRED' using errcode = '22023';
  end if;

  if char_length(trim(coalesce(p_complainant_name, ''))) < 1
     or char_length(trim(p_complainant_name)) > 120 then
    raise exception 'INVALID_NAME' using errcode = '22023';
  end if;

  if char_length(v_email) < 3
     or char_length(v_email) > 254
     or position('@' in v_email) < 2 then
    raise exception 'INVALID_EMAIL' using errcode = '22023';
  end if;

  if char_length(trim(coalesce(p_copyrighted_work, ''))) < 1
     or char_length(p_copyrighted_work) > 2000 then
    raise exception 'INVALID_WORK' using errcode = '22023';
  end if;

  if char_length(trim(coalesce(p_infringing_material, ''))) < 1
     or char_length(p_infringing_material) > 2000 then
    raise exception 'INVALID_MATERIAL' using errcode = '22023';
  end if;

  if char_length(trim(coalesce(p_material_url, ''))) < 1
     or char_length(p_material_url) > 2048 then
    raise exception 'INVALID_URL' using errcode = '22023';
  end if;

  insert into public.copyright_complaints (
    complainant_name,
    contact_email,
    copyrighted_work,
    infringing_material,
    material_url,
    good_faith_statement,
    authority_statement,
    request_id
  ) values (
    trim(p_complainant_name),
    v_email,
    trim(p_copyrighted_work),
    trim(p_infringing_material),
    trim(p_material_url),
    true,
    true,
    nullif(p_request_id, '')
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.submit_copyright_complaint(
  text, text, text, text, text, boolean, boolean, text
) from public;
grant execute on function public.submit_copyright_complaint(
  text, text, text, text, text, boolean, boolean, text
) to anon, authenticated;
