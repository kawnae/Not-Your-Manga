-- Tracker ownership, grants, and materialized catalogue visibility.

begin;

select extensions.plan(20);

select extensions.ok((select relrowsecurity and relforcerowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'library_entries'), 'library entries force RLS');
select extensions.ok((select relrowsecurity and relforcerowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'tracking_statistics'), 'tracking statistics force RLS');
select extensions.ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'ratings'), 'ratings use RLS');
select extensions.ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'comments'), 'comments use RLS');

select extensions.ok(exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'library_entries' and policyname = 'library_entries_select_own'), 'library select is owner-scoped');
select extensions.ok(exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'library_entries' and policyname = 'library_entries_insert_own_active'), 'library insert is owner/community-scoped');
select extensions.ok(exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'tracking_statistics' and policyname = 'tracking_statistics_select_own'), 'lifetime statistics are owner-scoped');
select extensions.ok(exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'ratings' and policyname = 'ratings_select_own'), 'ratings remain private');
select extensions.ok(exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'comments' and policyname = 'comments_select_visible_anon'), 'visible comments remain public');
select extensions.ok(exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'comment_reports' and policyname = 'comment_reports_insert_own'), 'comment reporting remains community-scoped');

select extensions.ok(has_table_privilege('anon', 'public.manga', 'SELECT'), 'anonymous visitors can select materialized manga');
select extensions.ok(not has_table_privilege('anon', 'public.manga', 'INSERT'), 'anonymous visitors cannot materialize manga');
select extensions.ok(not has_table_privilege('authenticated', 'public.manga', 'INSERT'), 'browser users cannot materialize manga');
select extensions.ok(has_table_privilege('authenticated', 'public.library_entries', 'INSERT'), 'authenticated users receive tracker mutation grants');
select extensions.ok(not has_table_privilege('anon', 'public.library_entries', 'SELECT'), 'anonymous visitors cannot read private libraries');

create or replace function extensions.tracker_test_as_user(p_user_id uuid)
returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);
end;
$$;

create or replace function extensions.tracker_test_reset_auth()
returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', '', true);
  perform set_config('request.jwt.claims', '', true);
end;
$$;

create or replace function extensions.tracker_test_count_entries_as(p_user_id uuid)
returns integer language plpgsql as $$
declare v_count integer;
begin
  perform extensions.tracker_test_as_user(p_user_id);
  select count(*)::integer into v_count from public.library_entries;
  perform extensions.tracker_test_reset_auth();
  return v_count;
end;
$$;

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000000', '81111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated', 'tracker-a@example.com', crypt('password-password', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"username":"tracker_a"}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000000000', '82222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated', 'tracker-b@example.com', crypt('password-password', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"username":"tracker_b"}'::jsonb, now(), now());

insert into public.manga (id, source, external_id, slug, title, synopsis, manga_type, series_status)
values ('83333333-3333-4333-8333-333333333333', 'fixture', 'rls-1', 'fixture-10-726c732d31-rls-title', 'RLS title', 'Synopsis', 'manga', 'ongoing');

select extensions.lives_ok(
  $$
    select extensions.tracker_test_as_user('81111111-1111-4111-8111-111111111111');
    insert into public.library_entries (user_id, manga_id, status, progress_chapters)
    values ('81111111-1111-4111-8111-111111111111', '83333333-3333-4333-8333-333333333333', 'reading', 2);
    select extensions.tracker_test_reset_auth();
  $$,
  'active user can insert their own tracker entry'
);

select extensions.throws_ok(
  $$
    select extensions.tracker_test_as_user('82222222-2222-4222-8222-222222222222');
    insert into public.library_entries (user_id, manga_id, status)
    values ('81111111-1111-4111-8111-111111111111', '83333333-3333-4333-8333-333333333333', 'plan_to_read');
  $$,
  '42501',
  null,
  'a user cannot write another owner''s tracker entry'
);
select extensions.tracker_test_reset_auth();

select extensions.is(
  extensions.tracker_test_count_entries_as('81111111-1111-4111-8111-111111111111'),
  1,
  'owner can read their tracker entry'
);
select extensions.tracker_test_reset_auth();

select extensions.is(
  extensions.tracker_test_count_entries_as('82222222-2222-4222-8222-222222222222'),
  0,
  'another user cannot read the tracker entry'
);
select extensions.tracker_test_reset_auth();

select extensions.is(
  (select count(*)::int from public.library_entries),
  1,
  'failed cross-owner mutation created no row'
);

select extensions.finish();
rollback;
