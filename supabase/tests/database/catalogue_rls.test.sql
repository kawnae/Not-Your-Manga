-- Task 7 RLS-oriented database tests (pgTAP)
-- Full role-switching tests require seeded auth.users / profiles and
-- `set local role authenticated` with request.jwt.claim.sub.
-- Run with: `npx supabase test db` after `npx supabase db reset`.

begin;

select extensions.plan(12);

select extensions.ok(
  (select relrowsecurity from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'manga'),
  'manga has RLS enabled'
);

select extensions.ok(
  (select relrowsecurity from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'ratings'),
  'ratings has RLS enabled'
);

select extensions.ok(
  (select relrowsecurity from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'reading_progress'),
  'reading_progress has RLS enabled'
);

select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'manga'
      and policyname = 'manga_select_published_anon'
  ),
  'published manga anon select policy exists'
);

select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'manga'
      and policyname = 'manga_insert_admin'
  ),
  'admin manga insert policy exists'
);

select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'ratings'
      and policyname = 'ratings_select_own'
  ),
  'ratings own-select policy exists'
);

select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'reading_progress'
      and policyname = 'reading_progress_select_own'
  ),
  'reading progress own-select policy exists'
);

select extensions.ok(
  not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'reading_progress'
      and policyname ilike '%admin%'
  ),
  'admins do not get a reading_progress admin select policy'
);

select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'comments'
      and policyname = 'comments_select_visible_anon'
  ),
  'visible comments anon select policy exists'
);

select extensions.ok(
  exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'protect_comment_moderation_fields'
  ),
  'comment moderation protection trigger function exists'
);

select extensions.ok(
  has_table_privilege('anon', 'public.manga_statistics', 'SELECT'),
  'anon can select manga_statistics (RLS still applies)'
);

select extensions.ok(
  not has_table_privilege('anon', 'public.manga_statistics', 'INSERT'),
  'anon cannot insert manga_statistics'
);

select extensions.finish();
rollback;
