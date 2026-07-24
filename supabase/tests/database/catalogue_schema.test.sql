-- Task 7 database tests (pgTAP)
-- Requires local Supabase + Docker: `npx supabase start` then `npx supabase test db`
-- These tests are not run automatically without local Supabase.

begin;

select extensions.plan(29);

select extensions.has_table('public', 'manga', 'manga table exists');
select extensions.has_table('public', 'genres', 'genres table exists');
select extensions.has_table('public', 'manga_genres', 'manga_genres table exists');
select extensions.has_table('public', 'chapters', 'chapters table exists');
select extensions.has_table('public', 'manga_covers', 'manga_covers table exists');
select extensions.has_table('public', 'chapter_pages', 'chapter_pages table exists');
select extensions.has_table('public', 'manga_statistics', 'manga_statistics table exists');
select extensions.has_table('public', 'ratings', 'ratings table exists');
select extensions.has_table('public', 'bookmarks', 'bookmarks table exists');
select extensions.has_table('public', 'reading_progress', 'reading_progress table exists');
select extensions.has_table('public', 'comments', 'comments table exists');
select extensions.has_table('public', 'comment_reports', 'comment_reports table exists');

select extensions.has_pk('public', 'manga', 'manga has primary key');
select extensions.has_pk('public', 'chapters', 'chapters has primary key');
select extensions.has_pk('public', 'ratings', 'ratings has primary key');

select extensions.throws_ok(
  $$insert into public.manga (
      slug, title, synopsis, author, manga_type, series_status, publication_status
    ) values (
      '-bad', 'T', 'S', 'A', 'manga', 'ongoing', 'draft'
    )$$,
  '23514',
  null,
  'invalid manga slug is rejected'
);

select extensions.lives_ok(
  $$insert into public.manga (
      id, slug, title, synopsis, author, manga_type, series_status, publication_status
    ) values (
      '11111111-1111-1111-1111-111111111111',
      'quiet-blade-test',
      'Quiet Blade Test',
      'Synopsis',
      'Author',
      'manga',
      'ongoing',
      'published'
    )$$,
  'valid published manga inserts'
);

select extensions.ok(
  exists (
    select 1 from public.manga_statistics
    where manga_id = '11111111-1111-1111-1111-111111111111'
  ),
  'statistics row created with manga'
);

select extensions.throws_ok(
  $$insert into public.manga (
      slug, title, synopsis, author, manga_type, series_status, publication_status
    ) values (
      'quiet-blade-test', 'Dup', 'S', 'A', 'manga', 'ongoing', 'draft'
    )$$,
  '23505',
  null,
  'duplicate manga slug fails'
);

select extensions.lives_ok(
  $$insert into public.chapters (
      id, manga_id, chapter_number, publication_status
    ) values (
      '22222222-2222-2222-2222-222222222222',
      '11111111-1111-1111-1111-111111111111',
      0,
      'published'
    )$$,
  'chapter zero allowed'
);

select extensions.throws_ok(
  $$insert into public.chapters (
      manga_id, chapter_number, publication_status
    ) values (
      '11111111-1111-1111-1111-111111111111',
      0,
      'draft'
    )$$,
  '23505',
  null,
  'duplicate chapter number within manga fails'
);

select extensions.throws_ok(
  $$insert into public.chapter_pages (
      chapter_id, page_number, r2_object_key, file_name, mime_type,
      file_size_bytes, width, height, upload_status
    ) values (
      '22222222-2222-2222-2222-222222222222',
      0,
      'pages/a.jpg',
      'a.jpg',
      'image/jpeg',
      10,
      10,
      10,
      'ready'
    )$$,
  '23514',
  null,
  'page_number below one fails'
);

select extensions.lives_ok(
  $$insert into public.chapter_pages (
      chapter_id, page_number, r2_object_key, file_name, mime_type,
      file_size_bytes, width, height, upload_status
    ) values (
      '22222222-2222-2222-2222-222222222222',
      1,
      'pages/b.jpg',
      'b.jpg',
      'image/jpeg',
      10,
      10,
      10,
      'ready'
    )$$,
  'valid page inserts'
);

select extensions.throws_ok(
  $$insert into public.chapter_pages (
      chapter_id, page_number, r2_object_key, file_name, mime_type,
      file_size_bytes, width, height, upload_status
    ) values (
      '22222222-2222-2222-2222-222222222222',
      1,
      'pages/c.jpg',
      'c.jpg',
      'image/jpeg',
      10,
      10,
      10,
      'ready'
    )$$,
  '23505',
  null,
  'duplicate page position fails'
);

select extensions.isnt_empty(
  $$select 1 from public.genres where slug = 'slice-of-life'$$,
  'seeded slice-of-life genre exists'
);

select extensions.has_function('public', 'is_admin', 'is_admin helper remains');
select extensions.has_function('public', 'set_updated_at', 'shared updated_at helper exists');
select extensions.has_function('public', 'refresh_manga_rating_stats', 'rating stats refresher exists');
select extensions.has_function(
  'public',
  'protect_comment_moderation_fields',
  'comment moderation protection exists'
);

select extensions.finish();
rollback;
