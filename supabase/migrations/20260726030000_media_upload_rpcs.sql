-- Task 12: Media upload RPCs (covers / chapter pages).
-- Forward-only. SECURITY INVOKER + is_admin_aal2. Do not auto-push.

-- ---------------------------------------------------------------------------
-- Pending rows may omit verified size/dims until finalization
-- ---------------------------------------------------------------------------

alter table public.manga_covers
  alter column file_size_bytes drop not null,
  alter column width drop not null,
  alter column height drop not null;

alter table public.manga_covers
  drop constraint if exists manga_covers_size_positive,
  drop constraint if exists manga_covers_dims_positive;

alter table public.manga_covers
  add constraint manga_covers_size_when_ready check (
    upload_status in ('pending', 'uploaded', 'failed')
    or file_size_bytes > 0
  ),
  add constraint manga_covers_dims_when_ready check (
    upload_status in ('pending', 'uploaded', 'failed')
    or (width > 0 and height > 0)
  );

alter table public.chapter_pages
  alter column file_size_bytes drop not null,
  alter column width drop not null,
  alter column height drop not null;

alter table public.chapter_pages
  drop constraint if exists chapter_pages_size_positive,
  drop constraint if exists chapter_pages_dims_positive;

alter table public.chapter_pages
  add constraint chapter_pages_size_when_ready check (
    upload_status in ('pending', 'uploaded', 'failed')
    or file_size_bytes > 0
  ),
  add constraint chapter_pages_dims_when_ready check (
    upload_status in ('pending', 'uploaded', 'failed')
    or (width > 0 and height > 0)
  );

-- Intent expiry for abandoned upload cleanup
alter table public.manga_covers
  add column if not exists intent_expires_at timestamptz;

alter table public.chapter_pages
  add column if not exists intent_expires_at timestamptz;

-- Tighten MIME (no GIF) for new writes; keep existing constraint replace
alter table public.manga_covers
  drop constraint if exists manga_covers_mime_supported;
alter table public.manga_covers
  add constraint manga_covers_mime_supported check (
    mime_type in ('image/jpeg', 'image/png', 'image/webp')
  );

alter table public.chapter_pages
  drop constraint if exists chapter_pages_mime_supported;
alter table public.chapter_pages
  add constraint chapter_pages_mime_supported check (
    mime_type in ('image/jpeg', 'image/png', 'image/webp')
  );

-- ---------------------------------------------------------------------------
-- Reserve cover upload intent
-- ---------------------------------------------------------------------------

create or replace function public.admin_reserve_cover_upload(
  p_manga_id uuid,
  p_r2_object_key text,
  p_file_name text,
  p_mime_type text,
  p_claimed_bytes bigint,
  p_intent_expires_at timestamptz
)
returns public.manga_covers
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.manga_covers;
begin
  if not public.is_admin_aal2() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if not exists (select 1 from public.manga m where m.id = p_manga_id) then
    raise exception 'manga_not_found' using errcode = 'P0002';
  end if;

  insert into public.manga_covers (
    manga_id,
    r2_object_key,
    file_name,
    mime_type,
    file_size_bytes,
    width,
    height,
    upload_status,
    is_active,
    uploaded_by,
    intent_expires_at
  ) values (
    p_manga_id,
    p_r2_object_key,
    p_file_name,
    p_mime_type,
    p_claimed_bytes,
    null,
    null,
    'pending',
    false,
    (select auth.uid()),
    p_intent_expires_at
  )
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.admin_reserve_cover_upload(uuid, text, text, text, bigint, timestamptz) from public;
revoke all on function public.admin_reserve_cover_upload(uuid, text, text, text, bigint, timestamptz) from anon;
grant execute on function public.admin_reserve_cover_upload(uuid, text, text, text, bigint, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Finalize cover (promote key + activate atomically when requested)
-- ---------------------------------------------------------------------------

create or replace function public.admin_finalize_cover_upload(
  p_cover_id uuid,
  p_final_object_key text,
  p_file_size_bytes bigint,
  p_width integer,
  p_height integer,
  p_etag text,
  p_checksum_sha256 text,
  p_activate boolean
)
returns public.manga_covers
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.manga_covers;
begin
  if not public.is_admin_aal2() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_row
  from public.manga_covers
  where id = p_cover_id
  for update;

  if not found then
    raise exception 'cover_not_found' using errcode = 'P0002';
  end if;

  if v_row.upload_status not in ('pending', 'uploaded', 'failed') then
    raise exception 'invalid_cover_state' using errcode = '22023';
  end if;

  if p_activate then
    update public.manga_covers
    set is_active = false
    where manga_id = v_row.manga_id
      and is_active = true
      and id is distinct from p_cover_id;
  end if;

  update public.manga_covers
  set
    r2_object_key = p_final_object_key,
    file_size_bytes = p_file_size_bytes,
    width = p_width,
    height = p_height,
    etag = p_etag,
    checksum_sha256 = p_checksum_sha256,
    upload_status = 'ready',
    is_active = case when p_activate then true else is_active end,
    intent_expires_at = null,
    updated_at = pg_catalog.now()
  where id = p_cover_id
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.admin_finalize_cover_upload(uuid, text, bigint, integer, integer, text, text, boolean) from public;
revoke all on function public.admin_finalize_cover_upload(uuid, text, bigint, integer, integer, text, text, boolean) from anon;
grant execute on function public.admin_finalize_cover_upload(uuid, text, bigint, integer, integer, text, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Activate cover
-- ---------------------------------------------------------------------------

create or replace function public.admin_activate_cover(p_cover_id uuid)
returns public.manga_covers
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.manga_covers;
begin
  if not public.is_admin_aal2() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_row
  from public.manga_covers
  where id = p_cover_id
  for update;

  if not found then
    raise exception 'cover_not_found' using errcode = 'P0002';
  end if;

  if v_row.upload_status is distinct from 'ready' then
    raise exception 'cover_not_ready' using errcode = '22023';
  end if;

  update public.manga_covers
  set is_active = false
  where manga_id = v_row.manga_id
    and is_active = true
    and id is distinct from p_cover_id;

  update public.manga_covers
  set is_active = true, updated_at = pg_catalog.now()
  where id = p_cover_id
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.admin_activate_cover(uuid) from public;
revoke all on function public.admin_activate_cover(uuid) from anon;
grant execute on function public.admin_activate_cover(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Reserve chapter page intents (jsonb array)
-- Each element: { page_number, r2_object_key, file_name, mime_type, claimed_bytes }
-- ---------------------------------------------------------------------------

create or replace function public.admin_reserve_chapter_page_uploads(
  p_chapter_id uuid,
  p_pages jsonb,
  p_intent_expires_at timestamptz
)
returns setof public.chapter_pages
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item jsonb;
  v_page_number integer;
begin
  if not public.is_admin_aal2() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if not exists (select 1 from public.chapters c where c.id = p_chapter_id) then
    raise exception 'chapter_not_found' using errcode = 'P0002';
  end if;

  if jsonb_typeof(p_pages) is distinct from 'array' or jsonb_array_length(p_pages) < 1 then
    raise exception 'invalid_pages' using errcode = '22023';
  end if;

  for v_item in select * from jsonb_array_elements(p_pages)
  loop
    v_page_number := (v_item ->> 'page_number')::integer;
    if exists (
      select 1
      from public.chapter_pages p
      where p.chapter_id = p_chapter_id
        and p.page_number = v_page_number
        and p.upload_status = 'ready'
    ) then
      raise exception 'duplicate_page' using errcode = '23505';
    end if;

    return query
    insert into public.chapter_pages (
      chapter_id,
      page_number,
      r2_object_key,
      file_name,
      mime_type,
      file_size_bytes,
      width,
      height,
      upload_status,
      uploaded_by,
      intent_expires_at
    ) values (
      p_chapter_id,
      v_page_number,
      v_item ->> 'r2_object_key',
      v_item ->> 'file_name',
      v_item ->> 'mime_type',
      (v_item ->> 'claimed_bytes')::bigint,
      null,
      null,
      'pending',
      (select auth.uid()),
      p_intent_expires_at
    )
    returning *;
  end loop;
end;
$$;

revoke all on function public.admin_reserve_chapter_page_uploads(uuid, jsonb, timestamptz) from public;
revoke all on function public.admin_reserve_chapter_page_uploads(uuid, jsonb, timestamptz) from anon;
grant execute on function public.admin_reserve_chapter_page_uploads(uuid, jsonb, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Finalize one chapter page
-- ---------------------------------------------------------------------------

create or replace function public.admin_finalize_chapter_page_upload(
  p_page_id uuid,
  p_final_object_key text,
  p_file_size_bytes bigint,
  p_width integer,
  p_height integer,
  p_etag text,
  p_checksum_sha256 text
)
returns public.chapter_pages
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.chapter_pages;
begin
  if not public.is_admin_aal2() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.chapter_pages
  set
    r2_object_key = p_final_object_key,
    file_size_bytes = p_file_size_bytes,
    width = p_width,
    height = p_height,
    etag = p_etag,
    checksum_sha256 = p_checksum_sha256,
    upload_status = 'ready',
    intent_expires_at = null,
    updated_at = pg_catalog.now()
  where id = p_page_id
    and upload_status in ('pending', 'uploaded', 'failed')
  returning * into v_row;

  if not found then
    raise exception 'page_not_found' using errcode = 'P0002';
  end if;

  return v_row;
end;
$$;

revoke all on function public.admin_finalize_chapter_page_upload(uuid, text, bigint, integer, integer, text, text) from public;
revoke all on function public.admin_finalize_chapter_page_upload(uuid, text, bigint, integer, integer, text, text) from anon;
grant execute on function public.admin_finalize_chapter_page_upload(uuid, text, bigint, integer, integer, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Reorder chapter pages (temp offset avoids unique conflicts)
-- ---------------------------------------------------------------------------

create or replace function public.admin_reorder_chapter_pages(
  p_chapter_id uuid,
  p_ordered_page_ids uuid[]
)
returns setof public.chapter_pages
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_index integer := 0;
  v_offset integer := 100000;
begin
  if not public.is_admin_aal2() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_ordered_page_ids is null or pg_catalog.array_length(p_ordered_page_ids, 1) is null then
    raise exception 'invalid_pages' using errcode = '22023';
  end if;

  -- Move to temporary high page numbers
  foreach v_id in array p_ordered_page_ids
  loop
    v_index := v_index + 1;
    update public.chapter_pages
    set page_number = v_offset + v_index,
        updated_at = pg_catalog.now()
    where id = v_id
      and chapter_id = p_chapter_id
      and upload_status = 'ready';
    if not found then
      raise exception 'page_not_found' using errcode = 'P0002';
    end if;
  end loop;

  v_index := 0;
  foreach v_id in array p_ordered_page_ids
  loop
    v_index := v_index + 1;
    update public.chapter_pages
    set page_number = v_index,
        updated_at = pg_catalog.now()
    where id = v_id
      and chapter_id = p_chapter_id;
  end loop;

  return query
  select *
  from public.chapter_pages
  where chapter_id = p_chapter_id
  order by page_number;
end;
$$;

revoke all on function public.admin_reorder_chapter_pages(uuid, uuid[]) from public;
revoke all on function public.admin_reorder_chapter_pages(uuid, uuid[]) from anon;
grant execute on function public.admin_reorder_chapter_pages(uuid, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Mark media failed / cancel pending
-- ---------------------------------------------------------------------------

create or replace function public.admin_mark_media_failed(
  p_kind text,
  p_id uuid
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.is_admin_aal2() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_kind = 'cover' then
    update public.manga_covers
    set upload_status = 'failed', updated_at = pg_catalog.now()
    where id = p_id
      and upload_status in ('pending', 'uploaded');
  elsif p_kind = 'page' then
    update public.chapter_pages
    set upload_status = 'failed', updated_at = pg_catalog.now()
    where id = p_id
      and upload_status in ('pending', 'uploaded');
  else
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.admin_mark_media_failed(text, uuid) from public;
revoke all on function public.admin_mark_media_failed(text, uuid) from anon;
grant execute on function public.admin_mark_media_failed(text, uuid) to authenticated;
