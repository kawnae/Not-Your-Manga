-- Performance Advisor: Auth RLS initplan + multiple permissive policies.
-- Forward-only. Preserves published / own / admin-AAL2 authorization semantics.
-- Do not auto-push this migration.

-- ---------------------------------------------------------------------------
-- is_admin_aal2: evaluate auth helpers once per statement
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
      where user_id = (select auth.uid())
        and role = 'admin'
    )
    and lower(coalesce((select auth.jwt()) ->> 'aal', '')) = 'aal2';
$$;

comment on function public.is_admin_aal2() is
  'Returns true only when auth.uid() has a trusted admin role and the JWT aal claim is aal2. Never trusts user_metadata or function arguments.';

-- ---------------------------------------------------------------------------
-- profiles
-- Auth RLS Initialization Plan: wrap auth.uid() in (select ...).
-- Multiple permissive SELECT: split anon vs authenticated; OR-combine for auth.
-- ---------------------------------------------------------------------------

drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_select_public_complete" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;

create policy "profiles_select_complete_anon"
  on public.profiles for select to anon
  using (username is not null and display_name is not null);

create policy "profiles_select_authenticated"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (username is not null and display_name is not null)
  );

create policy "profiles_update_own"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- manga
-- ---------------------------------------------------------------------------

drop policy if exists "manga_select_published" on public.manga;
drop policy if exists "manga_select_admin" on public.manga;
drop policy if exists "manga_write_admin" on public.manga;

create policy "manga_select_published_anon"
  on public.manga for select to anon
  using (publication_status = 'published');

create policy "manga_select_authenticated"
  on public.manga for select to authenticated
  using (
    publication_status = 'published'
    or (select public.is_admin_aal2())
  );

create policy "manga_insert_admin"
  on public.manga for insert to authenticated
  with check ((select public.is_admin_aal2()));

create policy "manga_update_admin"
  on public.manga for update to authenticated
  using ((select public.is_admin_aal2()))
  with check ((select public.is_admin_aal2()));

create policy "manga_delete_admin"
  on public.manga for delete to authenticated
  using ((select public.is_admin_aal2()));

-- ---------------------------------------------------------------------------
-- genres
-- Multiple permissive SELECT came from FOR ALL write overlapping select_all.
-- Split write into insert/update/delete only (select_all unchanged).
-- ---------------------------------------------------------------------------

drop policy if exists "genres_write_admin" on public.genres;

create policy "genres_insert_admin"
  on public.genres for insert to authenticated
  with check ((select public.is_admin_aal2()));

create policy "genres_update_admin"
  on public.genres for update to authenticated
  using ((select public.is_admin_aal2()))
  with check ((select public.is_admin_aal2()));

create policy "genres_delete_admin"
  on public.genres for delete to authenticated
  using ((select public.is_admin_aal2()));

-- ---------------------------------------------------------------------------
-- manga_genres
-- ---------------------------------------------------------------------------

drop policy if exists "manga_genres_select_published" on public.manga_genres;
drop policy if exists "manga_genres_select_admin" on public.manga_genres;
drop policy if exists "manga_genres_write_admin" on public.manga_genres;

create policy "manga_genres_select_published_anon"
  on public.manga_genres for select to anon
  using (public.manga_is_published(manga_id));

create policy "manga_genres_select_authenticated"
  on public.manga_genres for select to authenticated
  using (
    public.manga_is_published(manga_id)
    or (select public.is_admin_aal2())
  );

create policy "manga_genres_insert_admin"
  on public.manga_genres for insert to authenticated
  with check ((select public.is_admin_aal2()));

create policy "manga_genres_update_admin"
  on public.manga_genres for update to authenticated
  using ((select public.is_admin_aal2()))
  with check ((select public.is_admin_aal2()));

create policy "manga_genres_delete_admin"
  on public.manga_genres for delete to authenticated
  using ((select public.is_admin_aal2()));

-- ---------------------------------------------------------------------------
-- chapters
-- ---------------------------------------------------------------------------

drop policy if exists "chapters_select_published" on public.chapters;
drop policy if exists "chapters_select_admin" on public.chapters;
drop policy if exists "chapters_write_admin" on public.chapters;

create policy "chapters_select_published_anon"
  on public.chapters for select to anon
  using (
    publication_status = 'published'
    and public.manga_is_published(manga_id)
  );

create policy "chapters_select_authenticated"
  on public.chapters for select to authenticated
  using (
    (
      publication_status = 'published'
      and public.manga_is_published(manga_id)
    )
    or (select public.is_admin_aal2())
  );

create policy "chapters_insert_admin"
  on public.chapters for insert to authenticated
  with check ((select public.is_admin_aal2()));

create policy "chapters_update_admin"
  on public.chapters for update to authenticated
  using ((select public.is_admin_aal2()))
  with check ((select public.is_admin_aal2()));

create policy "chapters_delete_admin"
  on public.chapters for delete to authenticated
  using ((select public.is_admin_aal2()));

-- ---------------------------------------------------------------------------
-- manga_covers
-- ---------------------------------------------------------------------------

drop policy if exists "manga_covers_select_public" on public.manga_covers;
drop policy if exists "manga_covers_select_admin" on public.manga_covers;
drop policy if exists "manga_covers_write_admin" on public.manga_covers;

create policy "manga_covers_select_public_anon"
  on public.manga_covers for select to anon
  using (
    is_active
    and upload_status = 'ready'
    and public.manga_is_published(manga_id)
  );

create policy "manga_covers_select_authenticated"
  on public.manga_covers for select to authenticated
  using (
    (
      is_active
      and upload_status = 'ready'
      and public.manga_is_published(manga_id)
    )
    or (select public.is_admin_aal2())
  );

create policy "manga_covers_insert_admin"
  on public.manga_covers for insert to authenticated
  with check ((select public.is_admin_aal2()));

create policy "manga_covers_update_admin"
  on public.manga_covers for update to authenticated
  using ((select public.is_admin_aal2()))
  with check ((select public.is_admin_aal2()));

create policy "manga_covers_delete_admin"
  on public.manga_covers for delete to authenticated
  using ((select public.is_admin_aal2()));

-- ---------------------------------------------------------------------------
-- chapter_pages
-- ---------------------------------------------------------------------------

drop policy if exists "chapter_pages_select_public" on public.chapter_pages;
drop policy if exists "chapter_pages_select_admin" on public.chapter_pages;
drop policy if exists "chapter_pages_write_admin" on public.chapter_pages;

create policy "chapter_pages_select_public_anon"
  on public.chapter_pages for select to anon
  using (
    upload_status = 'ready'
    and public.chapter_is_publicly_readable(chapter_id)
  );

create policy "chapter_pages_select_authenticated"
  on public.chapter_pages for select to authenticated
  using (
    (
      upload_status = 'ready'
      and public.chapter_is_publicly_readable(chapter_id)
    )
    or (select public.is_admin_aal2())
  );

create policy "chapter_pages_insert_admin"
  on public.chapter_pages for insert to authenticated
  with check ((select public.is_admin_aal2()));

create policy "chapter_pages_update_admin"
  on public.chapter_pages for update to authenticated
  using ((select public.is_admin_aal2()))
  with check ((select public.is_admin_aal2()));

create policy "chapter_pages_delete_admin"
  on public.chapter_pages for delete to authenticated
  using ((select public.is_admin_aal2()));

-- ---------------------------------------------------------------------------
-- manga_statistics
-- ---------------------------------------------------------------------------

drop policy if exists "manga_statistics_select_published" on public.manga_statistics;
drop policy if exists "manga_statistics_select_admin" on public.manga_statistics;

create policy "manga_statistics_select_published_anon"
  on public.manga_statistics for select to anon
  using (public.manga_is_published(manga_id));

create policy "manga_statistics_select_authenticated"
  on public.manga_statistics for select to authenticated
  using (
    public.manga_is_published(manga_id)
    or (select public.is_admin_aal2())
  );

-- ---------------------------------------------------------------------------
-- comments
-- SELECT: visible (anon) + (visible OR own OR admin) for authenticated
-- UPDATE: own-visible OR admin (single policy)
-- ---------------------------------------------------------------------------

drop policy if exists "comments_select_visible_public" on public.comments;
drop policy if exists "comments_select_own" on public.comments;
drop policy if exists "comments_select_admin" on public.comments;
drop policy if exists "comments_update_own_visible" on public.comments;
drop policy if exists "comments_update_admin" on public.comments;

create policy "comments_select_visible_anon"
  on public.comments for select to anon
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

create policy "comments_select_authenticated"
  on public.comments for select to authenticated
  using (
    (
      status = 'visible'
      and (
        (manga_id is not null and public.manga_is_published(manga_id))
        or (
          chapter_id is not null
          and public.chapter_is_publicly_readable(chapter_id)
        )
      )
    )
    or user_id = (select auth.uid())
    or (select public.is_admin_aal2())
  );

create policy "comments_update_authenticated"
  on public.comments for update to authenticated
  using (
    (
      user_id = (select auth.uid())
      and status = 'visible'
    )
    or (select public.is_admin_aal2())
  )
  with check (
    (
      user_id = (select auth.uid())
      and status = 'visible'
    )
    or (select public.is_admin_aal2())
  );

-- ---------------------------------------------------------------------------
-- comment_reports
-- ---------------------------------------------------------------------------

drop policy if exists "comment_reports_select_own" on public.comment_reports;
drop policy if exists "comment_reports_select_admin" on public.comment_reports;

create policy "comment_reports_select_authenticated"
  on public.comment_reports for select to authenticated
  using (
    reporter_user_id = (select auth.uid())
    or (select public.is_admin_aal2())
  );

-- Keep insert_own / update_admin; wrap admin check for initplan consistency.
drop policy if exists "comment_reports_update_admin" on public.comment_reports;
create policy "comment_reports_update_admin"
  on public.comment_reports for update to authenticated
  using ((select public.is_admin_aal2()))
  with check ((select public.is_admin_aal2()));
