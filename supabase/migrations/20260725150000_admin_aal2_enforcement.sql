-- Task 10: Administrator AAL2 enforcement at the database boundary.
-- Application MFA UI must exist before pushing remotely.
-- Do not auto-push this migration.

-- ---------------------------------------------------------------------------
-- Helper: trusted admin role AND JWT aal claim == aal2
-- ---------------------------------------------------------------------------

create or replace function public.is_admin_aal2()
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select
    exists (
      select 1
      from public.user_roles
      where user_id = auth.uid()
        and role = 'admin'
    )
    and lower(coalesce(auth.jwt() ->> 'aal', '')) = 'aal2';
$$;

comment on function public.is_admin_aal2() is
  'Returns true only when auth.uid() has a trusted admin role and the JWT aal claim is aal2. Never trusts user_metadata or function arguments.';

revoke all on function public.is_admin_aal2() from public;
revoke all on function public.is_admin_aal2() from anon;
grant execute on function public.is_admin_aal2() to authenticated;

-- ---------------------------------------------------------------------------
-- Admin RLS policies require AAL2
-- ---------------------------------------------------------------------------

drop policy if exists "manga_select_admin" on public.manga;
create policy "manga_select_admin"
  on public.manga for select to authenticated
  using (public.is_admin_aal2());

drop policy if exists "manga_write_admin" on public.manga;
create policy "manga_write_admin"
  on public.manga for all to authenticated
  using (public.is_admin_aal2())
  with check (public.is_admin_aal2());

drop policy if exists "genres_write_admin" on public.genres;
create policy "genres_write_admin"
  on public.genres for all to authenticated
  using (public.is_admin_aal2())
  with check (public.is_admin_aal2());

drop policy if exists "manga_genres_select_admin" on public.manga_genres;
create policy "manga_genres_select_admin"
  on public.manga_genres for select to authenticated
  using (public.is_admin_aal2());

drop policy if exists "manga_genres_write_admin" on public.manga_genres;
create policy "manga_genres_write_admin"
  on public.manga_genres for all to authenticated
  using (public.is_admin_aal2())
  with check (public.is_admin_aal2());

drop policy if exists "chapters_select_admin" on public.chapters;
create policy "chapters_select_admin"
  on public.chapters for select to authenticated
  using (public.is_admin_aal2());

drop policy if exists "chapters_write_admin" on public.chapters;
create policy "chapters_write_admin"
  on public.chapters for all to authenticated
  using (public.is_admin_aal2())
  with check (public.is_admin_aal2());

drop policy if exists "manga_covers_select_admin" on public.manga_covers;
create policy "manga_covers_select_admin"
  on public.manga_covers for select to authenticated
  using (public.is_admin_aal2());

drop policy if exists "manga_covers_write_admin" on public.manga_covers;
create policy "manga_covers_write_admin"
  on public.manga_covers for all to authenticated
  using (public.is_admin_aal2())
  with check (public.is_admin_aal2());

drop policy if exists "chapter_pages_select_admin" on public.chapter_pages;
create policy "chapter_pages_select_admin"
  on public.chapter_pages for select to authenticated
  using (public.is_admin_aal2());

drop policy if exists "chapter_pages_write_admin" on public.chapter_pages;
create policy "chapter_pages_write_admin"
  on public.chapter_pages for all to authenticated
  using (public.is_admin_aal2())
  with check (public.is_admin_aal2());

drop policy if exists "manga_statistics_select_admin" on public.manga_statistics;
create policy "manga_statistics_select_admin"
  on public.manga_statistics for select to authenticated
  using (public.is_admin_aal2());

drop policy if exists "comments_select_admin" on public.comments;
create policy "comments_select_admin"
  on public.comments for select to authenticated
  using (public.is_admin_aal2());

drop policy if exists "comments_update_admin" on public.comments;
create policy "comments_update_admin"
  on public.comments for update to authenticated
  using (public.is_admin_aal2())
  with check (public.is_admin_aal2());

drop policy if exists "comment_reports_select_admin" on public.comment_reports;
create policy "comment_reports_select_admin"
  on public.comment_reports for select to authenticated
  using (public.is_admin_aal2());

drop policy if exists "comment_reports_update_admin" on public.comment_reports;
create policy "comment_reports_update_admin"
  on public.comment_reports for update to authenticated
  using (public.is_admin_aal2())
  with check (public.is_admin_aal2());

-- ---------------------------------------------------------------------------
-- Comment moderation trigger requires AAL2 for admin bypass
-- ---------------------------------------------------------------------------

create or replace function public.protect_comment_moderation_fields()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if public.is_admin_aal2() then
    return new;
  end if;

  if new.user_id is distinct from old.user_id
    or new.manga_id is distinct from old.manga_id
    or new.chapter_id is distinct from old.chapter_id
    or new.status is distinct from old.status
    or new.moderation_reason is distinct from old.moderation_reason
    or new.moderated_by is distinct from old.moderated_by
    or new.moderated_at is distinct from old.moderated_at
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

-- Admin catalogue RPCs (SECURITY INVOKER + is_admin_aal2).
-- Re-applied so authorization requires AAL2.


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
  if not public.is_admin_aal2() then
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
  if not public.is_admin_aal2() then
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
  if not public.is_admin_aal2() then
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
  if not public.is_admin_aal2() then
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
