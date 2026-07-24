-- Task 7 — Grants, RLS policies, and statistics triggers for catalogue + community.

-- ---------------------------------------------------------------------------
-- Helper predicates (invoker; locked search_path)
-- ---------------------------------------------------------------------------

create or replace function public.manga_is_published(p_manga_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select exists (
    select 1
    from public.manga m
    where m.id = p_manga_id
      and m.publication_status = 'published'
  );
$$;

create or replace function public.chapter_is_publicly_readable(p_chapter_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select exists (
    select 1
    from public.chapters c
    join public.manga m on m.id = c.manga_id
    where c.id = p_chapter_id
      and c.publication_status = 'published'
      and m.publication_status = 'published'
  );
$$;

revoke all on function public.manga_is_published(uuid) from public;
revoke all on function public.chapter_is_publicly_readable(uuid) from public;
grant execute on function public.manga_is_published(uuid) to anon, authenticated;
grant execute on function public.chapter_is_publicly_readable(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Statistics maintenance (SECURITY DEFINER — clients have no write grants)
-- ---------------------------------------------------------------------------

create or replace function public.refresh_manga_rating_stats(p_manga_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_manga_id is null then
    return;
  end if;

  perform 1
  from public.manga_statistics
  where manga_id = p_manga_id
  for update;

  update public.manga_statistics s
  set
    rating_count = coalesce(agg.cnt, 0),
    rating_average = coalesce(agg.avg_rating, 0),
    updated_at = now()
  from (
    select
      count(*)::integer as cnt,
      round(avg(r.rating)::numeric, 2) as avg_rating
    from public.ratings r
    where r.manga_id = p_manga_id
  ) agg
  where s.manga_id = p_manga_id;
end;
$$;

create or replace function public.refresh_manga_bookmark_stats(p_manga_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_manga_id is null then
    return;
  end if;

  perform 1
  from public.manga_statistics
  where manga_id = p_manga_id
  for update;

  update public.manga_statistics s
  set
    bookmark_count = (
      select count(*)::integer
      from public.bookmarks b
      where b.manga_id = p_manga_id
    ),
    updated_at = now()
  where s.manga_id = p_manga_id;
end;
$$;

create or replace function public.refresh_manga_published_chapter_stats(p_manga_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_manga_id is null then
    return;
  end if;

  perform 1
  from public.manga_statistics
  where manga_id = p_manga_id
  for update;

  update public.manga_statistics s
  set
    published_chapter_count = (
      select count(*)::integer
      from public.chapters c
      where c.manga_id = p_manga_id
        and c.publication_status = 'published'
    ),
    updated_at = now()
  where s.manga_id = p_manga_id;
end;
$$;

create or replace function public.refresh_manga_comment_stats(p_manga_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_manga_id is null then
    return;
  end if;

  perform 1
  from public.manga_statistics
  where manga_id = p_manga_id
  for update;

  update public.manga_statistics s
  set
    comment_count = (
      select count(*)::integer
      from public.comments c
      left join public.chapters ch on ch.id = c.chapter_id
      where c.status = 'visible'
        and (
          c.manga_id = p_manga_id
          or ch.manga_id = p_manga_id
        )
    ),
    updated_at = now()
  where s.manga_id = p_manga_id;
end;
$$;

create or replace function public.comment_parent_manga_id(
  p_manga_id uuid,
  p_chapter_id uuid
)
returns uuid
language sql
stable
security invoker
set search_path = public
as $$
  select case
    when p_manga_id is not null then p_manga_id
    else (
      select ch.manga_id
      from public.chapters ch
      where ch.id = p_chapter_id
    )
  end;
$$;

create or replace function public.trg_ratings_refresh_stats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.refresh_manga_rating_stats(old.manga_id);
    return old;
  end if;

  perform public.refresh_manga_rating_stats(new.manga_id);
  if tg_op = 'UPDATE' and new.manga_id is distinct from old.manga_id then
    perform public.refresh_manga_rating_stats(old.manga_id);
  end if;
  return new;
end;
$$;

create or replace function public.trg_bookmarks_refresh_stats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.refresh_manga_bookmark_stats(old.manga_id);
    return old;
  end if;

  perform public.refresh_manga_bookmark_stats(new.manga_id);
  if tg_op = 'UPDATE' and new.manga_id is distinct from old.manga_id then
    perform public.refresh_manga_bookmark_stats(old.manga_id);
  end if;
  return new;
end;
$$;

create or replace function public.trg_chapters_refresh_stats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.refresh_manga_published_chapter_stats(old.manga_id);
    return old;
  end if;

  perform public.refresh_manga_published_chapter_stats(new.manga_id);
  if tg_op = 'UPDATE' and new.manga_id is distinct from old.manga_id then
    perform public.refresh_manga_published_chapter_stats(old.manga_id);
  end if;
  return new;
end;
$$;

create or replace function public.trg_comments_refresh_stats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  old_manga uuid;
  new_manga uuid;
begin
  if tg_op = 'DELETE' then
    old_manga := public.comment_parent_manga_id(old.manga_id, old.chapter_id);
    perform public.refresh_manga_comment_stats(old_manga);
    return old;
  end if;

  new_manga := public.comment_parent_manga_id(new.manga_id, new.chapter_id);
  perform public.refresh_manga_comment_stats(new_manga);

  if tg_op = 'UPDATE' then
    old_manga := public.comment_parent_manga_id(old.manga_id, old.chapter_id);
    if old_manga is distinct from new_manga
      or old.status is distinct from new.status
    then
      perform public.refresh_manga_comment_stats(old_manga);
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.refresh_manga_rating_stats(uuid) from public, anon, authenticated;
revoke all on function public.refresh_manga_bookmark_stats(uuid) from public, anon, authenticated;
revoke all on function public.refresh_manga_published_chapter_stats(uuid) from public, anon, authenticated;
revoke all on function public.refresh_manga_comment_stats(uuid) from public, anon, authenticated;
revoke all on function public.comment_parent_manga_id(uuid, uuid) from public;
grant execute on function public.comment_parent_manga_id(uuid, uuid) to anon, authenticated;
revoke all on function public.trg_ratings_refresh_stats() from public, anon, authenticated;
revoke all on function public.trg_bookmarks_refresh_stats() from public, anon, authenticated;
revoke all on function public.trg_chapters_refresh_stats() from public, anon, authenticated;
revoke all on function public.trg_comments_refresh_stats() from public, anon, authenticated;

drop trigger if exists ratings_refresh_stats on public.ratings;
create trigger ratings_refresh_stats
  after insert or update or delete on public.ratings
  for each row
  execute function public.trg_ratings_refresh_stats();

drop trigger if exists bookmarks_refresh_stats on public.bookmarks;
create trigger bookmarks_refresh_stats
  after insert or update or delete on public.bookmarks
  for each row
  execute function public.trg_bookmarks_refresh_stats();

drop trigger if exists chapters_refresh_stats on public.chapters;
create trigger chapters_refresh_stats
  after insert or update or delete on public.chapters
  for each row
  execute function public.trg_chapters_refresh_stats();

drop trigger if exists comments_refresh_stats on public.comments;
create trigger comments_refresh_stats
  after insert or update or delete on public.comments
  for each row
  execute function public.trg_comments_refresh_stats();

-- ---------------------------------------------------------------------------
-- Grants + RLS: manga
-- ---------------------------------------------------------------------------

alter table public.manga enable row level security;
alter table public.manga force row level security;
revoke all on table public.manga from public, anon, authenticated;
grant select on table public.manga to anon, authenticated;
grant insert, update, delete on table public.manga to authenticated;

drop policy if exists "manga_select_published" on public.manga;
create policy "manga_select_published"
  on public.manga for select to anon, authenticated
  using (publication_status = 'published');

drop policy if exists "manga_select_admin" on public.manga;
create policy "manga_select_admin"
  on public.manga for select to authenticated
  using (public.is_admin());

drop policy if exists "manga_write_admin" on public.manga;
create policy "manga_write_admin"
  on public.manga for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- genres / manga_genres
-- ---------------------------------------------------------------------------

alter table public.genres enable row level security;
alter table public.genres force row level security;
revoke all on table public.genres from public, anon, authenticated;
grant select on table public.genres to anon, authenticated;
grant insert, update, delete on table public.genres to authenticated;

drop policy if exists "genres_select_all" on public.genres;
create policy "genres_select_all"
  on public.genres for select to anon, authenticated
  using (true);

drop policy if exists "genres_write_admin" on public.genres;
create policy "genres_write_admin"
  on public.genres for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

alter table public.manga_genres enable row level security;
alter table public.manga_genres force row level security;
revoke all on table public.manga_genres from public, anon, authenticated;
grant select on table public.manga_genres to anon, authenticated;
grant insert, update, delete on table public.manga_genres to authenticated;

drop policy if exists "manga_genres_select_published" on public.manga_genres;
create policy "manga_genres_select_published"
  on public.manga_genres for select to anon, authenticated
  using (public.manga_is_published(manga_id));

drop policy if exists "manga_genres_select_admin" on public.manga_genres;
create policy "manga_genres_select_admin"
  on public.manga_genres for select to authenticated
  using (public.is_admin());

drop policy if exists "manga_genres_write_admin" on public.manga_genres;
create policy "manga_genres_write_admin"
  on public.manga_genres for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- chapters
-- ---------------------------------------------------------------------------

alter table public.chapters enable row level security;
alter table public.chapters force row level security;
revoke all on table public.chapters from public, anon, authenticated;
grant select on table public.chapters to anon, authenticated;
grant insert, update, delete on table public.chapters to authenticated;

drop policy if exists "chapters_select_published" on public.chapters;
create policy "chapters_select_published"
  on public.chapters for select to anon, authenticated
  using (
    publication_status = 'published'
    and public.manga_is_published(manga_id)
  );

drop policy if exists "chapters_select_admin" on public.chapters;
create policy "chapters_select_admin"
  on public.chapters for select to authenticated
  using (public.is_admin());

drop policy if exists "chapters_write_admin" on public.chapters;
create policy "chapters_write_admin"
  on public.chapters for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- manga_covers
-- ---------------------------------------------------------------------------

alter table public.manga_covers enable row level security;
alter table public.manga_covers force row level security;
revoke all on table public.manga_covers from public, anon, authenticated;
grant select on table public.manga_covers to anon, authenticated;
grant insert, update, delete on table public.manga_covers to authenticated;

drop policy if exists "manga_covers_select_public" on public.manga_covers;
create policy "manga_covers_select_public"
  on public.manga_covers for select to anon, authenticated
  using (
    is_active
    and upload_status = 'ready'
    and public.manga_is_published(manga_id)
  );

drop policy if exists "manga_covers_select_admin" on public.manga_covers;
create policy "manga_covers_select_admin"
  on public.manga_covers for select to authenticated
  using (public.is_admin());

drop policy if exists "manga_covers_write_admin" on public.manga_covers;
create policy "manga_covers_write_admin"
  on public.manga_covers for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- chapter_pages
-- ---------------------------------------------------------------------------

alter table public.chapter_pages enable row level security;
alter table public.chapter_pages force row level security;
revoke all on table public.chapter_pages from public, anon, authenticated;
grant select on table public.chapter_pages to anon, authenticated;
grant insert, update, delete on table public.chapter_pages to authenticated;

drop policy if exists "chapter_pages_select_public" on public.chapter_pages;
create policy "chapter_pages_select_public"
  on public.chapter_pages for select to anon, authenticated
  using (
    upload_status = 'ready'
    and public.chapter_is_publicly_readable(chapter_id)
  );

drop policy if exists "chapter_pages_select_admin" on public.chapter_pages;
create policy "chapter_pages_select_admin"
  on public.chapter_pages for select to authenticated
  using (public.is_admin());

drop policy if exists "chapter_pages_write_admin" on public.chapter_pages;
create policy "chapter_pages_write_admin"
  on public.chapter_pages for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- manga_statistics
-- ---------------------------------------------------------------------------

alter table public.manga_statistics enable row level security;
alter table public.manga_statistics force row level security;
revoke all on table public.manga_statistics from public, anon, authenticated;
grant select on table public.manga_statistics to anon, authenticated;
-- No insert/update/delete grants for clients.

drop policy if exists "manga_statistics_select_published" on public.manga_statistics;
create policy "manga_statistics_select_published"
  on public.manga_statistics for select to anon, authenticated
  using (public.manga_is_published(manga_id));

drop policy if exists "manga_statistics_select_admin" on public.manga_statistics;
create policy "manga_statistics_select_admin"
  on public.manga_statistics for select to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- ratings
-- ---------------------------------------------------------------------------

alter table public.ratings enable row level security;
alter table public.ratings force row level security;
revoke all on table public.ratings from public, anon, authenticated;
grant select, insert, update, delete on table public.ratings to authenticated;

drop policy if exists "ratings_select_own" on public.ratings;
create policy "ratings_select_own"
  on public.ratings for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "ratings_insert_own_published" on public.ratings;
create policy "ratings_insert_own_published"
  on public.ratings for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.manga_is_published(manga_id)
  );

drop policy if exists "ratings_update_own" on public.ratings;
create policy "ratings_update_own"
  on public.ratings for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and public.manga_is_published(manga_id)
  );

drop policy if exists "ratings_delete_own" on public.ratings;
create policy "ratings_delete_own"
  on public.ratings for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- bookmarks
-- ---------------------------------------------------------------------------

alter table public.bookmarks enable row level security;
alter table public.bookmarks force row level security;
revoke all on table public.bookmarks from public, anon, authenticated;
grant select, insert, delete on table public.bookmarks to authenticated;

drop policy if exists "bookmarks_select_own" on public.bookmarks;
create policy "bookmarks_select_own"
  on public.bookmarks for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "bookmarks_insert_own_published" on public.bookmarks;
create policy "bookmarks_insert_own_published"
  on public.bookmarks for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.manga_is_published(manga_id)
  );

drop policy if exists "bookmarks_delete_own" on public.bookmarks;
create policy "bookmarks_delete_own"
  on public.bookmarks for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- reading_progress
-- ---------------------------------------------------------------------------

alter table public.reading_progress enable row level security;
alter table public.reading_progress force row level security;
revoke all on table public.reading_progress from public, anon, authenticated;
grant select, insert, update, delete on table public.reading_progress to authenticated;

drop policy if exists "reading_progress_select_own" on public.reading_progress;
create policy "reading_progress_select_own"
  on public.reading_progress for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "reading_progress_insert_own_public" on public.reading_progress;
create policy "reading_progress_insert_own_public"
  on public.reading_progress for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.chapter_is_publicly_readable(chapter_id)
  );

drop policy if exists "reading_progress_update_own" on public.reading_progress;
create policy "reading_progress_update_own"
  on public.reading_progress for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and public.chapter_is_publicly_readable(chapter_id)
  );

drop policy if exists "reading_progress_delete_own" on public.reading_progress;
create policy "reading_progress_delete_own"
  on public.reading_progress for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- comments
-- ---------------------------------------------------------------------------

alter table public.comments enable row level security;
alter table public.comments force row level security;
revoke all on table public.comments from public, anon, authenticated;
grant select on table public.comments to anon, authenticated;
grant insert, update on table public.comments to authenticated;
-- No delete grant for ordinary clients (hard delete deferred to privileged ops).

drop policy if exists "comments_select_visible_public" on public.comments;
create policy "comments_select_visible_public"
  on public.comments for select to anon, authenticated
  using (
    status = 'visible'
    and (
      (manga_id is not null and public.manga_is_published(manga_id))
      or (
        chapter_id is not null
        and public.chapter_is_publicly_readable(chapter_id)
      )
    )
  );

drop policy if exists "comments_select_own" on public.comments;
create policy "comments_select_own"
  on public.comments for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "comments_select_admin" on public.comments;
create policy "comments_select_admin"
  on public.comments for select to authenticated
  using (public.is_admin());

drop policy if exists "comments_insert_own_published" on public.comments;
create policy "comments_insert_own_published"
  on public.comments for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'visible'
    and moderation_reason is null
    and moderated_by is null
    and moderated_at is null
    and (
      (manga_id is not null and chapter_id is null and public.manga_is_published(manga_id))
      or (
        chapter_id is not null
        and manga_id is null
        and public.chapter_is_publicly_readable(chapter_id)
      )
    )
  );

drop policy if exists "comments_update_own_visible" on public.comments;
create policy "comments_update_own_visible"
  on public.comments for update to authenticated
  using (
    user_id = (select auth.uid())
    and status = 'visible'
  )
  with check (
    user_id = (select auth.uid())
    and status = 'visible'
  );

drop policy if exists "comments_update_admin" on public.comments;
create policy "comments_update_admin"
  on public.comments for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- comment_reports
-- ---------------------------------------------------------------------------

alter table public.comment_reports enable row level security;
alter table public.comment_reports force row level security;
revoke all on table public.comment_reports from public, anon, authenticated;
grant select, insert on table public.comment_reports to authenticated;
grant update on table public.comment_reports to authenticated;

drop policy if exists "comment_reports_select_own" on public.comment_reports;
create policy "comment_reports_select_own"
  on public.comment_reports for select to authenticated
  using (reporter_user_id = (select auth.uid()));

drop policy if exists "comment_reports_select_admin" on public.comment_reports;
create policy "comment_reports_select_admin"
  on public.comment_reports for select to authenticated
  using (public.is_admin());

drop policy if exists "comment_reports_insert_own" on public.comment_reports;
create policy "comment_reports_insert_own"
  on public.comment_reports for insert to authenticated
  with check (
    reporter_user_id = (select auth.uid())
    and status = 'open'
    and reviewed_by is null
    and reviewed_at is null
    and resolution_note is null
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

drop policy if exists "comment_reports_update_admin" on public.comment_reports;
create policy "comment_reports_update_admin"
  on public.comment_reports for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());
