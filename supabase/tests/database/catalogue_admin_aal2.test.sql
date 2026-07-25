-- Task 10: Administrator AAL2 enforcement (pgTAP)
-- Validates is_admin_aal2(), admin RLS/RPC gates, and unchanged public/user policies.

begin;

select extensions.plan(17);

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
        'authenticated', 'authenticated', 'user-aal2@example.com',
        crypt('password', gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
        now(), now()
      ),
      (
        '00000000-0000-0000-0000-000000000000',
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        'authenticated', 'authenticated', 'admin-aal2@example.com',
        crypt('password', gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        '{"role":"admin"}'::jsonb,
        now(), now()
      ),
      (
        '00000000-0000-0000-0000-000000000000',
        'cccccccc-cccc-cccc-cccc-cccccccccccc',
        'authenticated', 'authenticated', 'meta-admin@example.com',
        crypt('password', gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        '{"role":"admin"}'::jsonb,
        now(), now()
      )
    on conflict (id) do nothing;

    insert into public.profiles (id, username, display_name) values
      ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aal2_user', 'AAL2 User'),
      ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'aal2_admin', 'AAL2 Admin'),
      ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'meta_only', 'Meta Only')
    on conflict (id) do update
      set username = excluded.username,
          display_name = excluded.display_name;

    insert into public.user_roles (user_id, role)
    values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'admin')
    on conflict (user_id, role) do nothing;

    insert into public.manga (
      id, slug, title, synopsis, author, manga_type, series_status,
      publication_status, created_by
    ) values (
      'dddddddd-dddd-dddd-dddd-dddddddddddd',
      'aal2-draft-manga',
      'AAL2 Draft Manga',
      'Draft synopsis long enough for validation constraints here.',
      'Author',
      'manga',
      'ongoing',
      'draft',
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
    )
    on conflict (id) do nothing;
  $$,
  'seed users, trusted admin role, and draft manga'
);

select extensions.ok(
  exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'is_admin_aal2'
  ),
  'is_admin_aal2 helper exists'
);

select extensions.test_set_auth_user_aal(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'aal1'
);
select extensions.is(
  public.is_admin_aal2(),
  false,
  'normal user at AAL1 is denied by is_admin_aal2'
);

select extensions.test_set_auth_user_aal(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'aal2'
);
select extensions.is(
  public.is_admin_aal2(),
  false,
  'normal user at AAL2 is still denied without user_roles'
);

select extensions.test_set_auth_user_aal(
  'cccccccc-cccc-cccc-cccc-cccccccccccc'::uuid, 'aal2'
);
select extensions.is(
  public.is_admin_aal2(),
  false,
  'user_metadata.role=admin is denied without trusted user_roles'
);

select extensions.test_set_auth_user_aal(
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal1'
);
select extensions.is(
  public.is_admin_aal2(),
  false,
  'trusted administrator at AAL1 is denied'
);

select extensions.test_set_auth_user_aal(
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal2'
);
select extensions.is(
  public.is_admin_aal2(),
  true,
  'trusted administrator at AAL2 is allowed'
);

select extensions.test_set_auth_user_aal(
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, null
);
select extensions.is(
  public.is_admin_aal2(),
  false,
  'missing aal claim is denied'
);

select extensions.test_set_auth_user_aal(
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aalX'
);
select extensions.is(
  public.is_admin_aal2(),
  false,
  'malformed aal claim is denied'
);

select extensions.throws_ok(
  $$
    select extensions.test_set_auth_user_aal(
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal1'
    );
    select public.admin_create_manga_with_genres(
      'aal2-rpc-denied'::text,
      'AAL2 RPC Denied'::text,
      '{}'::text[],
      'Synopsis for AAL1 admin denial that is long enough.'::text,
      'Author'::text,
      null::text,
      null::text,
      'manga'::text,
      'ongoing'::text,
      'draft'::text,
      2024::smallint,
      null::timestamptz,
      '{}'::smallint[]
    );
  $$,
  '42501',
  'forbidden',
  'admin catalogue RPC at AAL1 is denied'
);

select extensions.lives_ok(
  $$
    select extensions.test_set_auth_user_aal(
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal2'
    );
    select public.admin_create_manga_with_genres(
      'aal2-rpc-allowed'::text,
      'AAL2 RPC Allowed'::text,
      '{}'::text[],
      'Synopsis for AAL2 admin allow that is long enough.'::text,
      'Author'::text,
      null::text,
      null::text,
      'manga'::text,
      'ongoing'::text,
      'draft'::text,
      2024::smallint,
      null::timestamptz,
      '{}'::smallint[]
    );
  $$,
  'admin catalogue RPC at AAL2 is allowed'
);

select extensions.test_set_auth_user_aal(
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal1'
);
select extensions.is(
  (select count(*)::int from public.manga where slug = 'aal2-draft-manga'),
  0,
  'AAL1 admin cannot select unpublished manga via RLS'
);

select extensions.test_set_auth_user_aal(
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal2'
);
select extensions.is(
  (select count(*)::int from public.manga where slug = 'aal2-draft-manga'),
  1,
  'AAL2 admin can select unpublished manga via RLS'
);

select extensions.lives_ok(
  $$
    reset role;
    insert into public.manga (
      slug, title, synopsis, author, manga_type, series_status,
      publication_status, published_at, created_by
    ) values (
      'aal2-published-manga',
      'AAL2 Published Manga',
      'Published synopsis long enough for validation constraints here.',
      'Author',
      'manga',
      'ongoing',
      'published',
      now(),
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
    )
    on conflict (slug) do nothing;
  $$,
  'seed published manga for public policy check'
);

select extensions.test_set_auth_user_aal(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'aal1'
);
select extensions.is(
  (select count(*)::int from public.manga where slug = 'aal2-published-manga'),
  1,
  'normal user can still read published manga'
);

select extensions.lives_ok(
  $$
    select extensions.test_set_auth_user_aal(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'aal1'
    );
    insert into public.ratings (user_id, manga_id, rating)
    values (
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid,
      (select id from public.manga where slug = 'aal2-published-manga'),
      4
    )
    on conflict (user_id, manga_id) do update set rating = excluded.rating;
  $$,
  'user-owned ratings insert still allowed'
);

select extensions.test_set_auth_user_aal(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'aal1'
);
select extensions.is(
  (
    select count(*)::int
    from public.ratings
    where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid
  ),
  1,
  'user can select own ratings'
);

select extensions.finish();

rollback;
