-- Stage 2/3: application cutover.
-- Apply immediately before deploying the tracker Worker. The expansion stage
-- must already be healthy. This transaction captures final legacy writes,
-- disables legacy app access, and switches shared community data to manga-only.

-- Rebuild the backfill once, with tracker triggers paused, so changes made by
-- the legacy app after Stage 1 cannot drift or double-count lifetime totals.
alter table public.library_entries disable trigger user;
delete from public.library_entries;
delete from public.tracking_statistics;

insert into public.library_entries (
  user_id, manga_id, status, progress_chapters, progress_chapters_high_water,
  started_at, created_at, updated_at
)
select
  b.user_id,
  b.manga_id,
  case when p.progress_chapters is null then 'plan_to_read' else 'reading' end,
  coalesce(p.progress_chapters, 0),
  coalesce(p.progress_chapters, 0),
  p.started_at,
  least(b.created_at, coalesce(p.started_at, b.created_at)),
  greatest(b.created_at, coalesce(p.updated_at, b.created_at))
from public.bookmarks b
left join lateral (
  select max(c.chapter_number) progress_chapters, min(rp.created_at) started_at, max(rp.updated_at) updated_at
  from public.reading_progress rp
  join public.chapters c on c.id = rp.chapter_id
  where rp.user_id = b.user_id and c.manga_id = b.manga_id
) p on true;

insert into public.library_entries (
  user_id, manga_id, status, progress_chapters, progress_chapters_high_water,
  started_at, created_at, updated_at
)
select
  rp.user_id, c.manga_id, 'reading', max(c.chapter_number), max(c.chapter_number),
  min(rp.created_at), min(rp.created_at), max(rp.updated_at)
from public.reading_progress rp
join public.chapters c on c.id = rp.chapter_id
group by rp.user_id, c.manga_id
on conflict (user_id, manga_id) do update set
  status = case when public.library_entries.status = 'plan_to_read' then 'reading' else public.library_entries.status end,
  progress_chapters = greatest(public.library_entries.progress_chapters, excluded.progress_chapters),
  progress_chapters_high_water = greatest(public.library_entries.progress_chapters_high_water, excluded.progress_chapters_high_water),
  started_at = coalesce(public.library_entries.started_at, excluded.started_at),
  updated_at = greatest(public.library_entries.updated_at, excluded.updated_at);

insert into public.tracking_statistics (user_id, chapters_read_lifetime)
select p.id, coalesce(h.chapter_count, 0)
from public.profiles p
left join (
  select user_id, count(*)::numeric chapter_count
  from public.read_chapter_history group by user_id
) h on h.user_id = p.id;

alter table public.library_entries enable trigger user;
update public.manga_statistics s
set tracked_count = (select count(*) from public.library_entries le where le.manga_id = s.manga_id);

-- Stop legacy writes before changing shared columns.
drop trigger if exists reading_progress_record_completed_chapter on public.reading_progress;
drop trigger if exists reading_progress_completed_at on public.reading_progress;
drop trigger if exists reading_progress_set_updated_at on public.reading_progress;
drop trigger if exists bookmarks_refresh_stats on public.bookmarks;
drop trigger if exists chapters_refresh_stats on public.chapters;
drop trigger if exists comments_refresh_stats on public.comments;

do $$
declare t text; p record;
begin
  foreach t in array array[
    'bookmarks', 'reading_progress', 'read_chapter_history',
    'chapter_pages', 'manga_covers', 'chapters', 'manga_genres', 'genres'
  ] loop
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t
    loop execute format('drop policy %I on public.%I', p.policyname, t); end loop;
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- Replace policies that referred to publication state or hosted chapters.
do $$
declare t text; p record;
begin
  foreach t in array array['manga', 'manga_statistics', 'ratings', 'comments', 'comment_reports']
  loop
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t
    loop execute format('drop policy %I on public.%I', p.policyname, t); end loop;
  end loop;
end $$;

-- Drop legacy functions before removing the columns they reference. No
-- CASCADE is used; the names and identity arguments are audited explicitly.
do $$
declare f record;
begin
  for f in
    select n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) args
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'admin_create_manga_with_genres', 'admin_update_manga_with_genres',
      'admin_delete_manga_safe', 'admin_delete_chapter_safe',
      'admin_create_chapter', 'admin_update_chapter',
      'admin_reserve_cover_upload', 'admin_finalize_cover_upload',
      'admin_activate_cover', 'admin_reserve_chapter_page_uploads',
      'admin_reserve_chapter_page_upload', 'admin_finalize_chapter_page_upload',
      'admin_reorder_chapter_pages', 'admin_mark_media_failed',
      'manga_is_published', 'chapter_is_publicly_readable',
      'refresh_manga_bookmark_stats', 'refresh_manga_published_chapter_stats',
      'comment_parent_manga_id', 'trg_bookmarks_refresh_stats',
      'trg_chapters_refresh_stats', 'record_completed_chapter',
      'manage_reading_progress_completed_at'
    )
  loop execute format('drop function %I.%I(%s)', f.nspname, f.proname, f.args); end loop;
end $$;

-- Every chapter comment now targets its parent manga while preserving display
-- context in the two legacy columns populated during expansion.
alter table public.comments drop constraint comments_exactly_one_target;
update public.comments cm
set
  manga_id = ch.manga_id,
  legacy_chapter_number = coalesce(cm.legacy_chapter_number, ch.chapter_number),
  legacy_chapter_title = coalesce(cm.legacy_chapter_title, ch.title)
from public.chapters ch
where cm.chapter_id = ch.id;
drop index if exists public.comments_chapter_id_idx;
alter table public.comments drop column chapter_id;
alter table public.comments alter column manga_id set not null;

alter table public.manga_statistics drop constraint manga_statistics_counts_non_negative;
alter table public.manga_statistics
  drop column bookmark_count,
  drop column published_chapter_count,
  add constraint manga_statistics_counts_non_negative check (
    rating_count >= 0 and tracked_count >= 0 and comment_count >= 0 and view_count >= 0
  );

drop index if exists public.manga_publication_status_idx;
alter table public.manga
  drop constraint manga_publication_status_supported,
  drop column publication_status,
  drop column published_at,
  drop column serialization,
  drop column author,
  drop column artist;

comment on column public.manga.created_by is
  'Legacy attribution only. Provider materialization is performed by trusted server code.';

create or replace function public.protect_comment_moderation_fields()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if public.is_admin_aal2() then return new; end if;
  if new.user_id is distinct from old.user_id
    or new.manga_id is distinct from old.manga_id
    or new.legacy_chapter_number is distinct from old.legacy_chapter_number
    or new.legacy_chapter_title is distinct from old.legacy_chapter_title
    or new.moderation_reason is distinct from old.moderation_reason
    or new.moderated_by is distinct from old.moderated_by
    or new.moderated_at is distinct from old.moderated_at
  then raise exception 'COMMENT_MODERATION_LOCKED' using errcode = '42501'; end if;
  if old.status is distinct from 'visible' then
    raise exception 'COMMENT_NOT_EDITABLE' using errcode = '42501';
  end if;
  if new.status is distinct from old.status and new.status is distinct from 'deleted_by_user' then
    raise exception 'COMMENT_MODERATION_LOCKED' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.refresh_manga_comment_stats(p_manga_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_manga_id is null then return; end if;
  update public.manga_statistics
  set comment_count = (
        select count(*) from public.comments c
        where c.manga_id = p_manga_id and c.status = 'visible'
      ),
      updated_at = now()
  where manga_id = p_manga_id;
end;
$$;

create or replace function public.trg_comments_refresh_stats()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.refresh_manga_comment_stats(coalesce(new.manga_id, old.manga_id));
  if tg_op = 'UPDATE' and old.manga_id is distinct from new.manga_id then
    perform public.refresh_manga_comment_stats(old.manga_id);
  end if;
  return coalesce(new, old);
end;
$$;

create trigger comments_refresh_stats
  after insert or update or delete on public.comments
  for each row execute function public.trg_comments_refresh_stats();

revoke insert, update, delete on public.manga from anon, authenticated;
revoke insert, update, delete on public.manga_statistics from anon, authenticated;
grant select on public.manga, public.manga_statistics to anon, authenticated;

create policy "manga_select_materialized" on public.manga
  for select to anon, authenticated using (true);
create policy "manga_statistics_select_materialized" on public.manga_statistics
  for select to anon, authenticated using (true);

create policy "ratings_select_own" on public.ratings
  for select to authenticated using (user_id = (select auth.uid()));
create policy "ratings_insert_own_active" on public.ratings
  for insert to authenticated with check (
    user_id = (select auth.uid()) and (select private.is_user_community_active())
  );
create policy "ratings_update_own_active" on public.ratings
  for update to authenticated
  using (user_id = (select auth.uid()) and (select private.is_user_community_active()))
  with check (user_id = (select auth.uid()) and (select private.is_user_community_active()));
create policy "ratings_delete_own_active" on public.ratings
  for delete to authenticated using (
    user_id = (select auth.uid()) and (select private.is_user_community_active())
  );

create policy "comments_select_visible_anon" on public.comments
  for select to anon using (status = 'visible');
create policy "comments_select_authenticated" on public.comments
  for select to authenticated using (
    status = 'visible' or user_id = (select auth.uid()) or (select public.is_admin_aal2())
  );
create policy "comments_insert_own_active" on public.comments
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and (select private.is_user_community_active())
    and status = 'visible'
    and legacy_chapter_number is null
    and legacy_chapter_title is null
    and moderation_reason is null
    and moderated_by is null
    and moderated_at is null
    and deleted_at is null
  );
create policy "comments_update_authenticated" on public.comments
  for update to authenticated
  using (
    (user_id = (select auth.uid()) and status = 'visible' and (select private.is_user_community_active()))
    or (select public.is_admin_aal2())
  )
  with check (
    (user_id = (select auth.uid()) and status in ('visible', 'deleted_by_user') and (select private.is_user_community_active()))
    or (select public.is_admin_aal2())
  );

create policy "comment_reports_select_authenticated" on public.comment_reports
  for select to authenticated using (
    reporter_user_id = (select auth.uid()) or (select public.is_admin_aal2())
  );
create policy "comment_reports_insert_own" on public.comment_reports
  for insert to authenticated with check (
    reporter_user_id = (select auth.uid())
    and (select private.is_user_community_active())
    and status = 'open'
    and reviewed_by is null
    and reviewed_at is null
    and resolution_note is null
    and resolution_code is null
    and exists (
      select 1 from public.comments c
      where c.id = comment_id and c.status = 'visible'
        and c.user_id is distinct from (select auth.uid())
    )
  );
create policy "comment_reports_update_admin" on public.comment_reports
  for update to authenticated
  using ((select public.is_admin_aal2()))
  with check ((select public.is_admin_aal2()));
