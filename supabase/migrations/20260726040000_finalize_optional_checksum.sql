-- Make finalize checksum arguments optional (NULL default).
-- Empty strings are normalized to NULL so the 64-char check constraint passes.
-- Does not change AAL2 gates, promotion semantics, or active-cover / page-order behaviour.

-- ---------------------------------------------------------------------------
-- Cover finalize: optional checksum + activate defaults
-- Signature identity remains (uuid, text, bigint, integer, integer, text, text, boolean).
-- ---------------------------------------------------------------------------

create or replace function public.admin_finalize_cover_upload(
  p_cover_id uuid,
  p_final_object_key text,
  p_file_size_bytes bigint,
  p_width integer,
  p_height integer,
  p_etag text,
  p_checksum_sha256 text default null,
  p_activate boolean default true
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
    checksum_sha256 = nullif(p_checksum_sha256, ''),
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
-- Chapter page finalize: optional checksum default
-- Signature identity remains (uuid, text, bigint, integer, integer, text, text).
-- ---------------------------------------------------------------------------

create or replace function public.admin_finalize_chapter_page_upload(
  p_page_id uuid,
  p_final_object_key text,
  p_file_size_bytes bigint,
  p_width integer,
  p_height integer,
  p_etag text,
  p_checksum_sha256 text default null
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
    checksum_sha256 = nullif(p_checksum_sha256, ''),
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
