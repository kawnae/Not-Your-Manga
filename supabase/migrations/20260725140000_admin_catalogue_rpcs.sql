-- Admin catalogue RPCs (SECURITY INVOKER + is_admin).
-- Atomic manga+genre writes and media-safe hard deletes.
-- Does not touch Cloudflare R2 objects.

-- ---------------------------------------------------------------------------
-- Create manga + genre links atomically
-- ---------------------------------------------------------------------------

create or replace function public.admin_create_manga_with_genres(
  p_slug text,
  p_title text,
  p_alternative_titles text[],
  p_synopsis text,
  p_author text,
  p_artist text,
  p_serialization text,
  p_manga_type text,
  p_series_status text,
  p_publication_status text,
  p_release_year smallint,
  p_published_at timestamptz,
  p_genre_ids smallint[]
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_manga_id uuid;
  v_genre_ids smallint[];
  v_published_at timestamptz;
begin
  if not public.is_admin() then
    raise exception 'forbidden'
      using errcode = '42501';
  end if;

  v_genre_ids := coalesce(
    (
      select array_agg(distinct g order by g)
      from unnest(coalesce(p_genre_ids, '{}'::smallint[])) as g
    ),
    '{}'::smallint[]
  );

  if exists (
    select 1
    from unnest(v_genre_ids) as requested(id)
    left join public.genres ge on ge.id = requested.id
    where ge.id is null
  ) then
    raise exception 'invalid_genre'
      using errcode = '22023';
  end if;

  v_published_at := p_published_at;
  if p_publication_status = 'published' and v_published_at is null then
    v_published_at := now();
  end if;
  if p_publication_status <> 'published' then
    v_published_at := null;
  end if;

  insert into public.manga (
    slug,
    title,
    alternative_titles,
    synopsis,
    author,
    artist,
    serialization,
    manga_type,
    series_status,
    publication_status,
    release_year,
    published_at,
    created_by
  )
  values (
    p_slug,
    p_title,
    coalesce(p_alternative_titles, '{}'::text[]),
    p_synopsis,
    p_author,
    p_artist,
    p_serialization,
    p_manga_type,
    p_series_status,
    p_publication_status,
    p_release_year,
    v_published_at,
    auth.uid()
  )
  returning id into v_manga_id;

  insert into public.manga_genres (manga_id, genre_id)
  select v_manga_id, genre_id
  from unnest(v_genre_ids) as genre_id;

  return v_manga_id;
end;
$$;

comment on function public.admin_create_manga_with_genres(
  text, text, text[], text, text, text, text, text, text, text, smallint, timestamptz, smallint[]
) is
  'Admin-only atomic manga insert + genre links. created_by = auth.uid().';

revoke all on function public.admin_create_manga_with_genres(
  text, text, text[], text, text, text, text, text, text, text, smallint, timestamptz, smallint[]
) from public;
revoke all on function public.admin_create_manga_with_genres(
  text, text, text[], text, text, text, text, text, text, text, smallint, timestamptz, smallint[]
) from anon;
grant execute on function public.admin_create_manga_with_genres(
  text, text, text[], text, text, text, text, text, text, text, smallint, timestamptz, smallint[]
) to authenticated;

-- ---------------------------------------------------------------------------
-- Update manga + replace genre links atomically
-- ---------------------------------------------------------------------------

create or replace function public.admin_update_manga_with_genres(
  p_manga_id uuid,
  p_slug text,
  p_title text,
  p_alternative_titles text[],
  p_synopsis text,
  p_author text,
  p_artist text,
  p_serialization text,
  p_manga_type text,
  p_series_status text,
  p_publication_status text,
  p_release_year smallint,
  p_published_at timestamptz,
  p_genre_ids smallint[]
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_genre_ids smallint[];
  v_published_at timestamptz;
  v_existing_published_at timestamptz;
begin
  if not public.is_admin() then
    raise exception 'forbidden'
      using errcode = '42501';
  end if;

  select published_at
    into v_existing_published_at
  from public.manga
  where id = p_manga_id
  for update;

  if not found then
    raise exception 'not_found'
      using errcode = 'P0002';
  end if;

  v_genre_ids := coalesce(
    (
      select array_agg(distinct g order by g)
      from unnest(coalesce(p_genre_ids, '{}'::smallint[])) as g
    ),
    '{}'::smallint[]
  );

  if exists (
    select 1
    from unnest(v_genre_ids) as requested(id)
    left join public.genres ge on ge.id = requested.id
    where ge.id is null
  ) then
    raise exception 'invalid_genre'
      using errcode = '22023';
  end if;

  v_published_at := p_published_at;
  if p_publication_status = 'published' then
    if v_published_at is null then
      v_published_at := coalesce(v_existing_published_at, now());
    end if;
  else
    v_published_at := null;
  end if;

  update public.manga
  set
    slug = p_slug,
    title = p_title,
    alternative_titles = coalesce(p_alternative_titles, '{}'::text[]),
    synopsis = p_synopsis,
    author = p_author,
    artist = p_artist,
    serialization = p_serialization,
    manga_type = p_manga_type,
    series_status = p_series_status,
    publication_status = p_publication_status,
    release_year = p_release_year,
    published_at = v_published_at
  where id = p_manga_id;

  delete from public.manga_genres where manga_id = p_manga_id;

  insert into public.manga_genres (manga_id, genre_id)
  select p_manga_id, genre_id
  from unnest(v_genre_ids) as genre_id;

  return p_manga_id;
end;
$$;

comment on function public.admin_update_manga_with_genres(
  uuid, text, text, text[], text, text, text, text, text, text, text, smallint, timestamptz, smallint[]
) is
  'Admin-only atomic manga update + genre replacement. Does not write statistics.';

revoke all on function public.admin_update_manga_with_genres(
  uuid, text, text, text[], text, text, text, text, text, text, text, smallint, timestamptz, smallint[]
) from public;
revoke all on function public.admin_update_manga_with_genres(
  uuid, text, text, text[], text, text, text, text, text, text, text, smallint, timestamptz, smallint[]
) from anon;
grant execute on function public.admin_update_manga_with_genres(
  uuid, text, text, text[], text, text, text, text, text, text, text, smallint, timestamptz, smallint[]
) to authenticated;

-- ---------------------------------------------------------------------------
-- Safe manga hard delete (blocked when media metadata exists)
-- ---------------------------------------------------------------------------

create or replace function public.admin_delete_manga_safe(
  p_manga_id uuid,
  p_confirmation_title text
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_title text;
  v_cover_count integer;
  v_page_count integer;
begin
  if not public.is_admin() then
    raise exception 'forbidden'
      using errcode = '42501';
  end if;

  select title into v_title
  from public.manga
  where id = p_manga_id
  for update;

  if not found then
    raise exception 'not_found'
      using errcode = 'P0002';
  end if;

  if v_title is distinct from p_confirmation_title then
    raise exception 'confirmation_mismatch'
      using errcode = '22023';
  end if;

  select count(*)::integer into v_cover_count
  from public.manga_covers
  where manga_id = p_manga_id;

  select count(*)::integer into v_page_count
  from public.chapter_pages cp
  inner join public.chapters c on c.id = cp.chapter_id
  where c.manga_id = p_manga_id;

  if v_cover_count > 0 or v_page_count > 0 then
    raise exception 'media_blocks_deletion'
      using errcode = 'P0001';
  end if;

  delete from public.manga where id = p_manga_id;

  return jsonb_build_object(
    'ok', true,
    'id', p_manga_id,
    'title', v_title
  );
end;
$$;

comment on function public.admin_delete_manga_safe(uuid, text) is
  'Admin hard-delete manga only when no cover/page metadata exists. Cascades DB rows only.';

revoke all on function public.admin_delete_manga_safe(uuid, text) from public;
revoke all on function public.admin_delete_manga_safe(uuid, text) from anon;
grant execute on function public.admin_delete_manga_safe(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Safe chapter hard delete (blocked when page metadata exists)
-- ---------------------------------------------------------------------------

create or replace function public.admin_delete_chapter_safe(
  p_chapter_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_page_count integer;
begin
  if not public.is_admin() then
    raise exception 'forbidden'
      using errcode = '42501';
  end if;

  perform 1 from public.chapters where id = p_chapter_id for update;
  if not found then
    raise exception 'not_found'
      using errcode = 'P0002';
  end if;

  select count(*)::integer into v_page_count
  from public.chapter_pages
  where chapter_id = p_chapter_id;

  if v_page_count > 0 then
    raise exception 'media_blocks_deletion'
      using errcode = 'P0001';
  end if;

  delete from public.chapters where id = p_chapter_id;

  return jsonb_build_object('ok', true, 'id', p_chapter_id);
end;
$$;

comment on function public.admin_delete_chapter_safe(uuid) is
  'Admin hard-delete chapter only when no chapter_pages rows exist.';

revoke all on function public.admin_delete_chapter_safe(uuid) from public;
revoke all on function public.admin_delete_chapter_safe(uuid) from anon;
grant execute on function public.admin_delete_chapter_safe(uuid) to authenticated;
