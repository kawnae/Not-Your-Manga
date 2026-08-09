-- Provider-backed tracker schema and irreversible lifetime-progress semantics.

begin;

select extensions.plan(43);

select extensions.has_table('public', 'manga', 'materialized manga references exist');
select extensions.has_table('public', 'library_entries', 'library entries exist');
select extensions.has_table('public', 'tracking_statistics', 'lifetime statistics exist');
select extensions.has_table('public', 'ratings', 'local ratings remain');
select extensions.has_table('public', 'comments', 'comments remain');
select extensions.has_table('public', 'comment_reports', 'comment reports remain');

select extensions.hasnt_table('public', 'chapters', 'hosted chapters are retired');
select extensions.hasnt_table('public', 'chapter_pages', 'hosted pages are retired');
select extensions.hasnt_table('public', 'manga_covers', 'R2 cover metadata is retired');
select extensions.hasnt_table('public', 'bookmarks', 'bookmarks are replaced by library entries');
select extensions.hasnt_table('public', 'reading_progress', 'page-level progress is retired');
select extensions.hasnt_table('public', 'read_chapter_history', 'hosted chapter history is retired');
select extensions.hasnt_table('public', 'genres', 'provider genres are normalized onto manga');
select extensions.hasnt_table('public', 'manga_genres', 'provider genres require no local join table');

select extensions.has_column('public', 'manga', 'source', 'provider source is stored');
select extensions.has_column('public', 'manga', 'external_id', 'provider identity is stored');
select extensions.has_column('public', 'manga', 'source_url', 'provider source URL is stored');
select extensions.has_column('public', 'manga', 'cover_url', 'provider cover URL is stored');
select extensions.has_column('public', 'manga', 'authors', 'normalized authors are stored');
select extensions.has_column('public', 'manga', 'artists', 'normalized artists are stored');
select extensions.has_column('public', 'manga', 'genre_names', 'normalized genres are stored');
select extensions.has_column('public', 'manga', 'total_chapters', 'known chapter total is optional');
select extensions.has_column('public', 'manga', 'total_volumes', 'known volume total is optional');
select extensions.hasnt_column('public', 'manga', 'publication_status', 'publishing workflow is retired');
select extensions.hasnt_column('public', 'manga', 'published_at', 'publishing timestamps are retired');
select extensions.has_column('public', 'comments', 'manga_id', 'comments target manga');
select extensions.has_column('public', 'comments', 'legacy_chapter_number', 'legacy chapter context is preserved');
select extensions.has_column('public', 'comments', 'legacy_chapter_title', 'legacy chapter title is preserved');
select extensions.hasnt_column('public', 'comments', 'chapter_id', 'comments no longer depend on chapters');
select extensions.has_column('public', 'manga_statistics', 'tracked_count', 'tracked count replaces bookmarks');
select extensions.hasnt_column('public', 'manga_statistics', 'published_chapter_count', 'published chapter count is retired');

select extensions.ok(
  exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'manga_source_external_id_unique'),
  'provider identity has a uniqueness boundary'
);
select extensions.ok(
  not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'admin_create_manga_with_genres', 'admin_create_chapter',
      'admin_reserve_cover_upload', 'admin_reserve_chapter_page_upload'
    )
  ),
  'admin publishing and upload RPCs are retired'
);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  '00000000-0000-0000-0000-000000000000',
  '71111111-1111-4111-8111-111111111111',
  'authenticated', 'authenticated', 'tracker-schema@example.com',
  crypt('password-password', gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"username":"tracker_schema"}'::jsonb, now(), now()
);

insert into public.manga (
  id, source, external_id, source_url, cover_url, slug, title, synopsis,
  authors, artists, genre_names, manga_type, series_status, total_chapters
) values (
  '72222222-2222-4222-8222-222222222222', 'fixture', 'tracker-42',
  'https://example.test/manga/42', 'https://example.test/covers/42.jpg',
  'fixture-20-747261636b65722d3432-tracker-title', 'Tracker Title', 'Synopsis',
  array['Author'], array['Artist'], array['Drama'], 'manga', 'ongoing', 12
);

select extensions.is(
  (select count(*)::int from public.manga_statistics where manga_id = '72222222-2222-4222-8222-222222222222'),
  1,
  'materialization creates local statistics'
);

insert into public.library_entries (
  user_id, manga_id, status, progress_chapters, progress_volumes
) values (
  '71111111-1111-4111-8111-111111111111',
  '72222222-2222-4222-8222-222222222222',
  'reading', 5, 1
);

select extensions.is(
  (select progress_chapters_high_water from public.library_entries where user_id = '71111111-1111-4111-8111-111111111111'),
  5::numeric,
  'initial progress establishes the high-water mark'
);
select extensions.is(
  (select chapters_read_lifetime from public.tracking_statistics where user_id = '71111111-1111-4111-8111-111111111111'),
  5::numeric,
  'initial progress contributes to lifetime chapters'
);
select extensions.is(
  (select tracked_count from public.manga_statistics where manga_id = '72222222-2222-4222-8222-222222222222'),
  1::bigint,
  'library entry increments tracked count'
);

update public.library_entries
set progress_chapters = 2
where user_id = '71111111-1111-4111-8111-111111111111';

select extensions.is(
  (select chapters_read_lifetime from public.tracking_statistics where user_id = '71111111-1111-4111-8111-111111111111'),
  5::numeric,
  'decreasing current progress never decreases lifetime chapters'
);

update public.library_entries
set progress_chapters = 7
where user_id = '71111111-1111-4111-8111-111111111111';

select extensions.is(
  (select chapters_read_lifetime from public.tracking_statistics where user_id = '71111111-1111-4111-8111-111111111111'),
  7::numeric,
  'only progress beyond the previous high-water mark increments lifetime chapters'
);

delete from public.library_entries
where user_id = '71111111-1111-4111-8111-111111111111';

select extensions.is(
  (select tracked_count from public.manga_statistics where manga_id = '72222222-2222-4222-8222-222222222222'),
  0::bigint,
  'removing a library entry decrements tracked count'
);
select extensions.is(
  (select chapters_read_lifetime from public.tracking_statistics where user_id = '71111111-1111-4111-8111-111111111111'),
  7::numeric,
  'removing a title preserves lifetime chapters forever'
);

insert into public.ratings (user_id, manga_id, rating)
values (
  '71111111-1111-4111-8111-111111111111',
  '72222222-2222-4222-8222-222222222222', 4
);
select extensions.is(
  (select rating_count from public.manga_statistics where manga_id = '72222222-2222-4222-8222-222222222222'),
  1,
  'local 1-5 ratings continue to update local statistics'
);

insert into public.comments (id, user_id, manga_id, body)
values (
  '73333333-3333-4333-8333-333333333333',
  '71111111-1111-4111-8111-111111111111',
  '72222222-2222-4222-8222-222222222222', 'Tracker comment'
);
select extensions.is(
  (select comment_count from public.manga_statistics where manga_id = '72222222-2222-4222-8222-222222222222'),
  1,
  'visible manga comments update local statistics'
);

select extensions.finish();
rollback;
