-- Task 15 follow-up: comment report deduplication (one unresolved per reporter/comment)

begin;

select extensions.plan(13);

create or replace function extensions.test_report_as_user(p_user_id uuid)
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user_id::text, 'role', 'authenticated')::text,
    true
  );
end;
$$;

create or replace function extensions.test_report_reset_auth()
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', '', true);
  perform set_config('request.jwt.claims', '', true);
end;
$$;

select extensions.ok(
  exists (
    select 1
    from pg_indexes
    where schemaname = 'public'
      and indexname = 'comment_reports_unresolved_unique'
  ),
  'comment_reports_unresolved_unique index exists'
);

select extensions.ok(
  not exists (
    select 1
    from pg_indexes
    where schemaname = 'public'
      and indexname = 'comment_reports_open_unique'
  ),
  'old comment_reports_open_unique index removed'
);

select extensions.is(
  (
    select array_agg(a.attname::text order by a.attnum)
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_index i on i.indexrelid = c.oid
    join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
    where n.nspname = 'public'
      and c.relname = 'comment_reports_unresolved_unique'
  ),
  array['comment_id', 'reporter_user_id'],
  'unresolved unique index columns are comment_id and reporter_user_id'
);

select extensions.is(
  (
    select pg_get_expr(i.indpred, i.indrelid)
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_index i on i.indexrelid = c.oid
    where n.nspname = 'public'
      and c.relname = 'comment_reports_unresolved_unique'
  ),
  '(status = ANY (ARRAY[''open''::text, ''reviewing''::text]))',
  'unresolved unique index predicate matches open/reviewing'
);

select extensions.lives_ok(
  $$
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at
    ) values
    (
      '00000000-0000-0000-0000-000000000000',
      'f1111111-1111-4111-8111-111111111111',
      'authenticated', 'authenticated', 'report-author@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"reportauthor","display_name":"Report Author"}'::jsonb,
      now(), now()
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      'f2222222-2222-4222-8222-222222222222',
      'authenticated', 'authenticated', 'report-reporter@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"reportreporter","display_name":"Report Reporter"}'::jsonb,
      now(), now()
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      'f3333333-3333-4333-8333-333333333333',
      'authenticated', 'authenticated', 'report-reporter2@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"reportreporter2","display_name":"Report Reporter 2"}'::jsonb,
      now(), now()
    );

    insert into public.profiles (id, username, display_name)
    values
      ('f1111111-1111-4111-8111-111111111111', 'reportauthor', 'Report Author'),
      ('f2222222-2222-4222-8222-222222222222', 'reportreporter', 'Report Reporter'),
      ('f3333333-3333-4333-8333-333333333333', 'reportreporter2', 'Report Reporter 2')
    on conflict (id) do update
      set username = excluded.username,
          display_name = excluded.display_name;

    insert into public.manga (
      id, slug, title, synopsis, author, artist, manga_type,
      series_status, publication_status, published_at, created_by
    ) values (
      'f4444444-4444-4444-8444-444444444444',
      'report-dedupe-manga',
      'Report Dedupe Manga',
      'Synopsis',
      'Author',
      'Artist',
      'manga',
      'ongoing',
      'published',
      now(),
      'f1111111-1111-4111-8111-111111111111'
    );

    insert into public.comments (id, user_id, manga_id, body)
    values (
      'f5555555-5555-4555-8555-555555555555',
      'f1111111-1111-4111-8111-111111111111',
      'f4444444-4444-4444-8444-444444444444',
      'Please report me'
    );
  $$,
  'seed report dedupe fixtures'
);

select extensions.lives_ok(
  $$
    select extensions.test_report_as_user('f2222222-2222-4222-8222-222222222222');
    insert into public.comment_reports (id, comment_id, reporter_user_id, reason, details)
    values (
      'f6666666-6666-4666-8666-666666666666',
      'f5555555-5555-4555-8555-555555555555',
      'f2222222-2222-4222-8222-222222222222',
      'spam',
      'first report'
    );
  $$,
  'reporter can open first report'
);

select extensions.throws_ok(
  $$
    select extensions.test_report_as_user('f2222222-2222-4222-8222-222222222222');
    insert into public.comment_reports (comment_id, reporter_user_id, reason)
    values (
      'f5555555-5555-4555-8555-555555555555',
      'f2222222-2222-4222-8222-222222222222',
      'spam'
    );
  $$,
  '23505',
  null,
  'same-reason unresolved duplicate denied'
);

select extensions.throws_ok(
  $$
    select extensions.test_report_as_user('f2222222-2222-4222-8222-222222222222');
    insert into public.comment_reports (comment_id, reporter_user_id, reason)
    values (
      'f5555555-5555-4555-8555-555555555555',
      'f2222222-2222-4222-8222-222222222222',
      'harassment'
    );
  $$,
  '23505',
  null,
  'different-reason unresolved duplicate denied'
);

select extensions.test_report_reset_auth();

select extensions.lives_ok(
  $$
    select extensions.test_report_as_user('f3333333-3333-4333-8333-333333333333');
    insert into public.comment_reports (comment_id, reporter_user_id, reason)
    values (
      'f5555555-5555-4555-8555-555555555555',
      'f3333333-3333-4333-8333-333333333333',
      'spam'
    );
  $$,
  'different reporter may report the same comment'
);

select extensions.test_report_reset_auth();

select extensions.lives_ok(
  $$
    update public.comment_reports
    set status = 'dismissed', resolution_code = 'no_violation'
    where id = 'f6666666-6666-4666-8666-666666666666';

    select extensions.test_report_as_user('f2222222-2222-4222-8222-222222222222');
    insert into public.comment_reports (comment_id, reporter_user_id, reason)
    values (
      'f5555555-5555-4555-8555-555555555555',
      'f2222222-2222-4222-8222-222222222222',
      'harassment'
    );
  $$,
  'dismissed report permits a later report'
);

select extensions.test_report_reset_auth();

select extensions.throws_ok(
  $$
    select extensions.test_report_as_user('f1111111-1111-4111-8111-111111111111');
    insert into public.comment_reports (comment_id, reporter_user_id, reason)
    values (
      'f5555555-5555-4555-8555-555555555555',
      'f1111111-1111-4111-8111-111111111111',
      'spam'
    );
  $$,
  '42501',
  null,
  'self-report remains denied'
);

select extensions.test_report_reset_auth();

select extensions.throws_ok(
  $$
    update public.comments
    set status = 'hidden'
    where id = 'f5555555-5555-4555-8555-555555555555';

    select extensions.test_report_as_user('f3333333-3333-4333-8333-333333333333');
    insert into public.comment_reports (comment_id, reporter_user_id, reason)
    values (
      'f5555555-5555-4555-8555-555555555555',
      'f3333333-3333-4333-8333-333333333333',
      'spam'
    );
  $$,
  '42501',
  null,
  'hidden comment report remains denied'
);

select extensions.test_report_reset_auth();

select extensions.ok(
  (
    select count(*)::int
    from public.comment_reports
    where comment_id = 'f5555555-5555-4555-8555-555555555555'
      and reporter_user_id = 'f2222222-2222-4222-8222-222222222222'
  ) >= 2,
  'existing report history is preserved after later report'
);

select extensions.finish();
rollback;
