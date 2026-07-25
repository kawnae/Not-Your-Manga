-- Admin catalogue RPC tests (pgTAP)

begin;

select extensions.plan(15);

create or replace function extensions.test_set_auth_user(
  p_user_id uuid,
  p_aal text default 'aal1'
)
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claim.aal', coalesce(p_aal, 'aal1'), true);
  perform set_config(
    'request.jwt.claims',
    json_build_object(
      'sub', p_user_id::text,
      'role', 'authenticated',
      'aal', coalesce(p_aal, 'aal1')
    )::text,
    true
  );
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
        'authenticated', 'authenticated', 'user-rpc@example.com',
        crypt('password', gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
        now(), now()
      ),
      (
        '00000000-0000-0000-0000-000000000000',
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        'authenticated', 'authenticated', 'admin-rpc@example.com',
        crypt('password', gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        '{"role":"admin"}'::jsonb,
        now(), now()
      )
    on conflict (id) do nothing;

    insert into public.profiles (id, username, display_name) values
      ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'rpc_user', 'RPC User'),
      ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'rpc_admin', 'RPC Admin')
    on conflict (id) do update
      set username = excluded.username,
          display_name = excluded.display_name;

    insert into public.user_roles (user_id, role)
    values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'admin')
    on conflict (user_id, role) do nothing;
  $$,
  'seed auth users, profiles, and admin role'
);

select extensions.throws_ok(
  $$
    select extensions.test_set_auth_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid);
    select public.admin_create_manga_with_genres(
      'rpc-user-manga'::text,
      'RPC User Manga'::text,
      '{}'::text[],
      'Synopsis for non-admin attempt that is long enough.'::text,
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
  'non-admin cannot call admin_create_manga_with_genres'
);

select extensions.lives_ok(
  $$
    select extensions.test_set_auth_user('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal2');
    select public.admin_create_manga_with_genres(
      'rpc-admin-manga'::text,
      'RPC Admin Manga'::text,
      array['Alt Title']::text[],
      'Synopsis for admin create that is long enough.'::text,
      'Author'::text,
      'Artist'::text,
      'Jump'::text,
      'manga'::text,
      'ongoing'::text,
      'draft'::text,
      2024::smallint,
      null::timestamptz,
      array[
        (select id from public.genres where slug = 'action'),
        (select id from public.genres where slug = 'drama')
      ]::smallint[]
    );
  $$,
  'admin can create manga with genres'
);

select extensions.ok(
  exists (
    select 1 from public.manga
    where slug = 'rpc-admin-manga'
      and created_by = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid
  ),
  'manga row exists with admin created_by'
);

select extensions.ok(
  exists (
    select 1 from public.manga_statistics ms
    join public.manga m on m.id = ms.manga_id
    where m.slug = 'rpc-admin-manga'
  ),
  'manga_statistics row created by trigger'
);

select extensions.is(
  (
    select count(*)::integer
    from public.manga_genres mg
    join public.manga m on m.id = mg.manga_id
    where m.slug = 'rpc-admin-manga'
  ),
  2,
  'two genre links created'
);

select extensions.throws_ok(
  $$
    select extensions.test_set_auth_user('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal2');
    select public.admin_create_manga_with_genres(
      'rpc-bad-genre'::text,
      'Bad Genre Manga'::text,
      '{}'::text[],
      'Synopsis that is long enough for constraints.'::text,
      'Author'::text,
      null::text,
      null::text,
      'manga'::text,
      'ongoing'::text,
      'draft'::text,
      null::smallint,
      null::timestamptz,
      array[32767]::smallint[]
    );
  $$,
  '22023',
  'invalid_genre',
  'invalid genre ids fail create'
);

select extensions.ok(
  not exists (select 1 from public.manga where slug = 'rpc-bad-genre'),
  'invalid genre create leaves no manga row'
);

select extensions.throws_ok(
  $$
    select extensions.test_set_auth_user('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal2');
    select public.admin_create_manga_with_genres(
      'rpc-admin-manga'::text,
      'Duplicate Slug'::text,
      '{}'::text[],
      'Synopsis that is long enough for constraints.'::text,
      'Author'::text,
      null::text,
      null::text,
      'manga'::text,
      'ongoing'::text,
      'draft'::text,
      null::smallint,
      null::timestamptz,
      '{}'::smallint[]
    );
  $$,
  '23505',
  null,
  'duplicate slug fails'
);

select extensions.lives_ok(
  $$
    select extensions.test_set_auth_user('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal2');
    select public.admin_update_manga_with_genres(
      (select id from public.manga where slug = 'rpc-admin-manga'),
      'rpc-admin-manga'::text,
      'RPC Admin Manga Updated'::text,
      array['New Alt']::text[],
      'Updated synopsis for admin manga that is long enough.'::text,
      'Author'::text,
      'Artist'::text,
      'Jump'::text,
      'manga'::text,
      'hiatus'::text,
      'published'::text,
      2025::smallint,
      now(),
      array[(select id from public.genres where slug = 'romance')]::smallint[]
    );
  $$,
  'admin can update manga and replace genres'
);

select extensions.is(
  (
    select count(*)::integer
    from public.manga_genres mg
    join public.manga m on m.id = mg.manga_id
    where m.slug = 'rpc-admin-manga'
  ),
  1,
  'genre links replaced atomically'
);

select extensions.lives_ok(
  $$
    select extensions.test_set_auth_user('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal2');
    insert into public.chapters (
      manga_id, chapter_number, title, publication_status, created_by
    ) values (
      (select id from public.manga where slug = 'rpc-admin-manga'),
      1, 'First', 'draft',
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid
    );
  $$,
  'admin can insert chapter'
);

select extensions.throws_ok(
  $$
    select extensions.test_set_auth_user('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal2');
    insert into public.chapters (
      manga_id, chapter_number, title, publication_status, created_by
    ) values (
      (select id from public.manga where slug = 'rpc-admin-manga'),
      1, 'Dup', 'draft',
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid
    );
  $$,
  '23505',
  null,
  'duplicate chapter number fails'
);

select extensions.lives_ok(
  $$
    select extensions.test_set_auth_user('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal2');
    select public.admin_delete_manga_safe(
      (select id from public.manga where slug = 'rpc-admin-manga'),
      'RPC Admin Manga Updated'::text
    );
  $$,
  'safe manga delete succeeds without media metadata'
);

select extensions.ok(
  not exists (select 1 from public.manga where slug = 'rpc-admin-manga'),
  'manga deleted and cascades'
);

select extensions.finish();
rollback;
