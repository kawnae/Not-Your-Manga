-- Admin catalogue media-blocked deletion (pgTAP)

begin;

select extensions.plan(4);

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
    ) values (
      '00000000-0000-0000-0000-000000000000',
      'cccccccc-cccc-cccc-cccc-cccccccccccc',
      'authenticated', 'authenticated', 'admin-media@example.com',
      crypt('password', gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
      now(), now()
    ) on conflict (id) do nothing;

    insert into public.profiles (id, username, display_name)
    values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'media_admin', 'Media Admin')
    on conflict (id) do update
      set username = excluded.username, display_name = excluded.display_name;

    insert into public.user_roles (user_id, role)
    values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'admin')
    on conflict (user_id, role) do nothing;

    select extensions.test_set_auth_user('cccccccc-cccc-cccc-cccc-cccccccccccc'::uuid, 'aal2');

    select public.admin_create_manga_with_genres(
      'rpc-media-manga'::text,
      'Media Manga'::text,
      '{}'::text[],
      'Has a cover metadata row for deletion blocking.'::text,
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

    insert into public.manga_covers (
      manga_id, r2_object_key, file_name, mime_type, file_size_bytes,
      width, height, upload_status, is_active
    ) values (
      (select id from public.manga where slug = 'rpc-media-manga'),
      'covers/rpc-media-manga/cover.webp',
      'cover.webp', 'image/webp', 1024, 100, 100, 'ready', true
    );
  $$,
  'seed manga with cover metadata'
);

select extensions.throws_ok(
  $$
    select extensions.test_set_auth_user('cccccccc-cccc-cccc-cccc-cccccccccccc'::uuid, 'aal2');
    select public.admin_delete_manga_safe(
      (select id from public.manga where slug = 'rpc-media-manga'),
      'Media Manga'::text
    );
  $$,
  'P0001',
  'media_blocks_deletion',
  'manga delete blocked when cover metadata exists'
);

select extensions.lives_ok(
  $$
    select extensions.test_set_auth_user('cccccccc-cccc-cccc-cccc-cccccccccccc'::uuid, 'aal2');
    insert into public.chapters (
      manga_id, chapter_number, title, publication_status, created_by
    ) values (
      (select id from public.manga where slug = 'rpc-media-manga'),
      1, 'Paged', 'draft',
      'cccccccc-cccc-cccc-cccc-cccccccccccc'::uuid
    );

    insert into public.chapter_pages (
      chapter_id, page_number, r2_object_key, file_name, mime_type,
      file_size_bytes, width, height, upload_status
    ) values (
      (select id from public.chapters where title = 'Paged'),
      1, 'pages/rpc-media-manga/1.webp', '1.webp', 'image/webp',
      2048, 800, 1200, 'ready'
    );
  $$,
  'seed chapter with page metadata'
);

select extensions.throws_ok(
  $$
    select extensions.test_set_auth_user('cccccccc-cccc-cccc-cccc-cccccccccccc'::uuid, 'aal2');
    select public.admin_delete_chapter_safe(
      (select id from public.chapters where title = 'Paged')
    );
  $$,
  'P0001',
  'media_blocks_deletion',
  'chapter delete blocked when page metadata exists'
);

select extensions.finish();
rollback;
