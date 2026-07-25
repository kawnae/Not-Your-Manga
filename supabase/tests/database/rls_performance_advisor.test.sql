-- Performance Advisor RLS cleanup: semantic equivalence + auth behaviour

begin;

select extensions.plan(27);

create or replace function extensions.test_set_auth_user_aal(
  p_user_id uuid,
  p_aal text default null
)
returns void
language plpgsql
as $$
declare
  v_claims json;
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  if p_aal is null then
    perform set_config('request.jwt.claim.aal', '', true);
    v_claims := json_build_object(
      'sub', p_user_id::text,
      'role', 'authenticated'
    );
  else
    perform set_config('request.jwt.claim.aal', p_aal, true);
    v_claims := json_build_object(
      'sub', p_user_id::text,
      'role', 'authenticated',
      'aal', p_aal
    );
  end if;

  perform set_config('request.jwt.claims', v_claims::text, true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Seed
-- ---------------------------------------------------------------------------

select extensions.lives_ok(
  $$
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at
    ) values
      (
        '00000000-0000-0000-0000-000000000000',
        'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        'authenticated', 'authenticated', 'perf-user@example.com',
        crypt('password', gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
        now(), now()
      ),
      (
        '00000000-0000-0000-0000-000000000000',
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        'authenticated', 'authenticated', 'perf-admin@example.com',
        crypt('password', gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        '{"role":"admin"}'::jsonb,
        now(), now()
      ),
      (
        '00000000-0000-0000-0000-000000000000',
        'cccccccc-cccc-cccc-cccc-cccccccccccc',
        'authenticated', 'authenticated', 'perf-other@example.com',
        crypt('password', gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
        now(), now()
      )
    on conflict (id) do nothing;

    insert into public.profiles (id, username, display_name) values
      ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'perf_user', 'Perf User'),
      ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'perf_admin', 'Perf Admin'),
      ('cccccccc-cccc-cccc-cccc-cccccccccccc', null, null)
    on conflict (id) do update
      set username = excluded.username,
          display_name = excluded.display_name;

    insert into public.user_roles (user_id, role)
    values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'admin')
    on conflict (user_id, role) do nothing;

    insert into public.manga (
      id, slug, title, synopsis, author, manga_type, series_status,
      publication_status, published_at, created_by
    ) values
      (
        'dddddddd-dddd-dddd-dddd-dddddddddddd',
        'perf-published',
        'Perf Published',
        'Published synopsis long enough for validation constraints here.',
        'Author', 'manga', 'ongoing', 'published', now(),
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
      ),
      (
        'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
        'perf-draft',
        'Perf Draft',
        'Draft synopsis long enough for validation constraints here.',
        'Author', 'manga', 'ongoing', 'draft', null,
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
      )
    on conflict (id) do nothing;

    insert into public.genres (id, name, slug) values
      (9001, 'Perf Action', 'perf-action')
    on conflict (id) do nothing;

    insert into public.manga_genres (manga_id, genre_id) values
      ('dddddddd-dddd-dddd-dddd-dddddddddddd', 9001),
      ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 9001)
    on conflict do nothing;

    insert into public.chapters (
      id, manga_id, chapter_number, title, publication_status, published_at, created_by
    ) values
      (
        'ffffffff-ffff-ffff-ffff-ffffffffffff',
        'dddddddd-dddd-dddd-dddd-dddddddddddd',
        1, 'Pub Ch 1', 'published', now(),
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
      ),
      (
        '99999999-9999-4999-8999-999999999999',
        'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
        1, 'Draft Ch 1', 'draft', null,
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
      )
    on conflict (id) do nothing;

    insert into public.comments (
      id, user_id, manga_id, chapter_id, body, status
    ) values
      (
        '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        'dddddddd-dddd-dddd-dddd-dddddddddddd',
        null, 'Visible own comment', 'visible'
      ),
      (
        '22222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        'cccccccc-cccc-cccc-cccc-cccccccccccc',
        'dddddddd-dddd-dddd-dddd-dddddddddddd',
        null, 'Hidden other comment', 'hidden'
      )
    on conflict (id) do nothing;

    insert into public.comment_reports (
      id, comment_id, reporter_user_id, reason, status
    ) values (
      '33333333-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'cccccccc-cccc-cccc-cccc-cccccccccccc',
      'spam',
      'open'
    )
    on conflict (id) do nothing;
  $$,
  'seed performance RLS fixtures'
);

-- ---------------------------------------------------------------------------
-- Policy shape: no overlapping permissive SELECT for authenticated
-- ---------------------------------------------------------------------------

select extensions.is(
  (
    select count(*)::int
    from pg_policies
    where schemaname = 'public'
      and tablename = 'manga'
      and cmd = 'SELECT'
      and 'authenticated' = any (roles)
  ),
  1,
  'manga has a single authenticated SELECT policy'
);

select extensions.is(
  (
    select count(*)::int
    from pg_policies
    where schemaname = 'public'
      and tablename = 'comments'
      and cmd = 'SELECT'
      and 'authenticated' = any (roles)
  ),
  1,
  'comments has a single authenticated SELECT policy'
);

select extensions.is(
  (
    select count(*)::int
    from pg_policies
    where schemaname = 'public'
      and tablename = 'comments'
      and cmd = 'UPDATE'
      and 'authenticated' = any (roles)
  ),
  1,
  'comments has a single authenticated UPDATE policy'
);

select extensions.is(
  (
    select count(*)::int
    from pg_policies
    where schemaname = 'public'
      and tablename = 'profiles'
      and cmd = 'SELECT'
      and 'authenticated' = any (roles)
  ),
  1,
  'profiles has a single authenticated SELECT policy'
);

select extensions.ok(
  exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'profiles'
      and policyname = 'profiles_update_own'
      and qual ilike '%( SELECT auth.uid()%'
  ),
  'profiles_update_own wraps auth.uid() in a scalar subquery'
);

select extensions.ok(
  not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'manga', 'genres', 'manga_genres', 'chapters',
        'manga_covers', 'chapter_pages'
      )
      and cmd = 'ALL'
  ),
  'catalogue admin write policies are no longer FOR ALL'
);

-- ---------------------------------------------------------------------------
-- Anonymous access
-- ---------------------------------------------------------------------------

set local role anon;
select set_config('request.jwt.claim.role', 'anon', true);
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select extensions.is(
  (select count(*)::int from public.manga where slug = 'perf-published'),
  1,
  'anon can read published manga'
);

select extensions.is(
  (select count(*)::int from public.manga where slug = 'perf-draft'),
  0,
  'anon cannot read draft manga'
);

select extensions.is(
  (select count(*)::int from public.profiles where username = 'perf_user'),
  1,
  'anon can read complete profiles'
);

select extensions.is(
  (
    select count(*)::int
    from public.profiles
    where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'
  ),
  0,
  'anon cannot read incomplete profiles'
);

select extensions.is(
  (
    select count(*)::int
    from public.comments
    where id = '22222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  ),
  0,
  'anon cannot read hidden comments'
);

-- ---------------------------------------------------------------------------
-- Authenticated user (non-admin)
-- ---------------------------------------------------------------------------

select extensions.test_set_auth_user_aal(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'aal1'
);

select extensions.is(
  (select count(*)::int from public.manga where slug = 'perf-published'),
  1,
  'authenticated user can read published manga'
);

select extensions.is(
  (select count(*)::int from public.manga where slug = 'perf-draft'),
  0,
  'authenticated non-admin cannot read draft manga'
);

select extensions.is(
  (
    select count(*)::int
    from public.profiles
    where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  ),
  1,
  'user can select own profile'
);

select extensions.is(
  (
    select count(*)::int
    from public.profiles
    where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'
  ),
  0,
  'user cannot select another incomplete profile'
);

select extensions.is(
  (
    select count(*)::int
    from public.comments
    where id = '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  ),
  1,
  'user can select own visible comment'
);

select extensions.is(
  (
    select count(*)::int
    from public.comments
    where id = '22222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  ),
  0,
  'user cannot select another user hidden comment'
);

select extensions.is(
  (
    select count(*)::int
    from public.comment_reports
    where id = '33333333-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  ),
  0,
  'user cannot select another user report'
);

select extensions.is(
  public.is_admin_aal2(),
  false,
  'user_metadata cannot grant admin via is_admin_aal2'
);

select extensions.throws_ok(
  $$
    insert into public.manga (
      slug, title, synopsis, author, manga_type, series_status,
      publication_status, created_by
    ) values (
      'perf-user-denied',
      'Denied',
      'Synopsis long enough for validation constraints here.',
      'Author', 'manga', 'ongoing', 'draft',
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
    );
  $$,
  '42501',
  'new row violates row-level security policy for table "manga"',
  'normal user cannot insert manga'
);

-- ---------------------------------------------------------------------------
-- Admin AAL1 denied / AAL2 allowed
-- ---------------------------------------------------------------------------

select extensions.test_set_auth_user_aal(
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal1'
);

select extensions.is(
  (select count(*)::int from public.manga where slug = 'perf-draft'),
  0,
  'AAL1 admin cannot select draft manga'
);

select extensions.is(
  (
    select count(*)::int
    from public.comment_reports
    where id = '33333333-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  ),
  0,
  'AAL1 admin cannot select all reports'
);

select extensions.test_set_auth_user_aal(
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal2'
);

select extensions.is(
  (select count(*)::int from public.manga where slug = 'perf-draft'),
  1,
  'AAL2 admin can select draft manga'
);

select extensions.is(
  (
    select count(*)::int
    from public.comments
    where id = '22222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  ),
  1,
  'AAL2 admin can select hidden comments'
);

select extensions.is(
  (
    select count(*)::int
    from public.comment_reports
    where id = '33333333-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  ),
  1,
  'AAL2 admin can select reports'
);

select extensions.lives_ok(
  $$
    select extensions.test_set_auth_user_aal(
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal2'
    );
    update public.comments
    set status = 'hidden',
        moderation_reason = 'spam',
        moderated_by = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        moderated_at = now()
    where id = '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  $$,
  'AAL2 admin can moderate comments via consolidated UPDATE policy'
);

select extensions.finish();

rollback;
