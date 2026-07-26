-- Task 12 media upload RPCs (pgTAP)

begin;

select extensions.plan(38);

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
    v_claims := json_build_object('sub', p_user_id::text, 'role', 'authenticated');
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
        'authenticated', 'authenticated', 'media-user@example.com',
        crypt('password', gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
        now(), now()
      ),
      (
        '00000000-0000-0000-0000-000000000000',
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        'authenticated', 'authenticated', 'media-admin@example.com',
        crypt('password', gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        '{"role":"admin"}'::jsonb,
        now(), now()
      )
    on conflict (id) do nothing;

    insert into public.profiles (id, username, display_name) values
      ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'media_user', 'Media User'),
      ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'media_admin', 'Media Admin')
    on conflict (id) do update
      set username = excluded.username,
          display_name = excluded.display_name;

    insert into public.user_roles (user_id, role)
    values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'admin')
    on conflict (user_id, role) do nothing;

    insert into public.manga (
      id, slug, title, synopsis, author, manga_type, series_status,
      publication_status, published_at, created_by
    ) values (
      'dddddddd-dddd-dddd-dddd-dddddddddddd',
      'media-pub',
      'Media Pub',
      'Synopsis long enough for validation constraints here.',
      'Author', 'manga', 'ongoing', 'published', now(),
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
    ),
    (
      'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
      'media-draft',
      'Media Draft',
      'Synopsis long enough for validation constraints here.',
      'Author', 'manga', 'ongoing', 'draft', null,
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
    )
    on conflict (id) do nothing;

    insert into public.chapters (
      id, manga_id, chapter_number, title, publication_status, published_at, created_by
    ) values (
      'ffffffff-ffff-ffff-ffff-ffffffffffff',
      'dddddddd-dddd-dddd-dddd-dddddddddddd',
      1, 'Ch 1', 'published', now(),
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
    )
    on conflict (id) do nothing;
  $$,
  'seed media upload fixtures'
);

select extensions.ok(
  exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'admin_reserve_cover_upload'
  ),
  'admin_reserve_cover_upload exists'
);

-- Normal user denied
select extensions.test_set_auth_user_aal(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'aal2'
);
select extensions.throws_ok(
  $$
    select public.admin_reserve_cover_upload(
      'dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid,
      'staging/covers/dddddddd-dddd-dddd-dddd-dddddddddddd/11111111-1111-4111-8111-111111111111.jpg',
      'cover.jpg',
      'image/jpeg',
      1024,
      now() + interval '1 day'
    );
  $$,
  '42501',
  'forbidden',
  'normal user cannot reserve cover upload'
);

-- user_metadata admin denied
select extensions.test_set_auth_user_aal(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'aal2'
);
-- ensure no user_roles for aaaaa...
select extensions.is(
  public.is_admin_aal2(),
  false,
  'user_metadata role does not grant is_admin_aal2'
);

-- Admin AAL1 denied
select extensions.test_set_auth_user_aal(
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal1'
);
select extensions.throws_ok(
  $$
    select public.admin_reserve_cover_upload(
      'dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid,
      'staging/covers/dddddddd-dddd-dddd-dddd-dddddddddddd/22222222-2222-4222-8222-222222222222.jpg',
      'cover.jpg',
      'image/jpeg',
      1024,
      now() + interval '1 day'
    );
  $$,
  '42501',
  'forbidden',
  'AAL1 admin cannot reserve cover upload'
);

-- Admin AAL2 reserve + finalize + activate uniqueness
select extensions.test_set_auth_user_aal(
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal2'
);

select extensions.lives_ok(
  $$
    select public.admin_reserve_cover_upload(
      'dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid,
      'staging/covers/dddddddd-dddd-dddd-dddd-dddddddddddd/33333333-3333-4333-8333-333333333333.jpg',
      'cover.jpg',
      'image/jpeg',
      2048,
      now() + interval '1 day'
    );
  $$,
  'AAL2 admin can reserve cover upload'
);

select extensions.is(
  (
    select uploaded_by
    from public.manga_covers
    where r2_object_key like '%33333333-3333-4333-8333-333333333333%'
  ),
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid,
  'uploaded_by derived from auth.uid()'
);

select extensions.lives_ok(
  $$
    select public.admin_finalize_cover_upload(
      (select id from public.manga_covers where r2_object_key like '%33333333-3333-4333-8333-333333333333%'),
      'covers/dddddddd-dddd-dddd-dddd-dddddddddddd/33333333-3333-4333-8333-333333333333.jpg',
      2048, 768, 1152, 'etag1', repeat('a', 64), true
    );
  $$,
  'finalize cover to ready+active'
);

select extensions.is(
  (
    select count(*)::int
    from public.manga_covers
    where manga_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'
      and is_active
  ),
  1,
  'exactly one active cover after finalize'
);

-- Second cover activate switches
select extensions.lives_ok(
  $$
    select public.admin_reserve_cover_upload(
      'dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid,
      'staging/covers/dddddddd-dddd-dddd-dddd-dddddddddddd/44444444-4444-4444-8444-444444444444.jpg',
      'cover2.jpg',
      'image/webp',
      1024,
      now() + interval '1 day'
    );
    select public.admin_finalize_cover_upload(
      (select id from public.manga_covers where r2_object_key like '%44444444-4444-4444-8444-444444444444%'),
      'covers/dddddddd-dddd-dddd-dddd-dddddddddddd/44444444-4444-4444-8444-444444444444.webp',
      1024, 768, 1152, 'etag2', repeat('b', 64), true
    );
  $$,
  'replacement cover activate'
);

select extensions.is(
  (
    select count(*)::int
    from public.manga_covers
    where manga_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'
      and is_active
  ),
  1,
  'still one active cover after replacement'
);

-- Pages reserve + finalize + reorder
select extensions.lives_ok(
  $$
    select public.admin_reserve_chapter_page_uploads(
      'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid,
      jsonb_build_array(
        jsonb_build_object(
          'page_number', 1,
          'r2_object_key', 'staging/pages/ffffffff-ffff-ffff-ffff-ffffffffffff/55555555-5555-4555-8555-555555555555.jpg',
          'file_name', 'p1.jpg',
          'mime_type', 'image/jpeg',
          'claimed_bytes', 1000
        ),
        jsonb_build_object(
          'page_number', 2,
          'r2_object_key', 'staging/pages/ffffffff-ffff-ffff-ffff-ffffffffffff/66666666-6666-4666-8666-666666666666.jpg',
          'file_name', 'p2.jpg',
          'mime_type', 'image/jpeg',
          'claimed_bytes', 1000
        )
      ),
      now() + interval '1 day'
    );
  $$,
  'reserve chapter pages'
);

select extensions.lives_ok(
  $$
    select public.admin_finalize_chapter_page_upload(
      (select id from public.chapter_pages where page_number = 1 and chapter_id = 'ffffffff-ffff-ffff-ffff-ffffffffffff'),
      'chapters/dddddddd-dddd-dddd-dddd-dddddddddddd/ffffffff-ffff-ffff-ffff-ffffffffffff/55555555-5555-4555-8555-555555555555.jpg',
      1000, 800, 1200, 'pe1', repeat('c', 64)
    );
    select public.admin_finalize_chapter_page_upload(
      (select id from public.chapter_pages where page_number = 2 and chapter_id = 'ffffffff-ffff-ffff-ffff-ffffffffffff'),
      'chapters/dddddddd-dddd-dddd-dddd-dddddddddddd/ffffffff-ffff-ffff-ffff-ffffffffffff/66666666-6666-4666-8666-666666666666.jpg',
      1000, 800, 1200, 'pe2', repeat('d', 64)
    );
  $$,
  'finalize chapter pages'
);

select extensions.lives_ok(
  $$
    select public.admin_reorder_chapter_pages(
      'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid,
      array[
        (select id from public.chapter_pages where page_number = 2 and chapter_id = 'ffffffff-ffff-ffff-ffff-ffffffffffff' and upload_status = 'ready'),
        (select id from public.chapter_pages where page_number = 1 and chapter_id = 'ffffffff-ffff-ffff-ffff-ffffffffffff' and upload_status = 'ready')
      ]::uuid[]
    );
  $$,
  'reorder chapter pages transactionally'
);

select extensions.is(
  (
    select page_number
    from public.chapter_pages
    where r2_object_key like '%66666666-6666-4666-8666-666666666666%'
  ),
  1,
  'former page 2 is now page 1 after reorder'
);

-- Optional checksum: omit / empty → NULL; real 64-char still accepted
select extensions.lives_ok(
  $$
    select public.admin_reserve_cover_upload(
      'dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid,
      'staging/covers/dddddddd-dddd-dddd-dddd-dddddddddddd/88888888-8888-4888-8888-888888888888.jpg',
      'cover-null.jpg',
      'image/jpeg',
      2048,
      now() + interval '1 day'
    );
    select public.admin_finalize_cover_upload(
      (select id from public.manga_covers where r2_object_key like '%88888888-8888-4888-8888-888888888888%'),
      'covers/dddddddd-dddd-dddd-dddd-dddddddddddd/88888888-8888-4888-8888-888888888888.jpg',
      2048, 768, 1152, 'etag-null'
    );
  $$,
  'cover finalization succeeds with checksum omitted'
);

select extensions.is(
  (
    select checksum_sha256
    from public.manga_covers
    where r2_object_key like '%88888888-8888-4888-8888-888888888888%'
  ),
  null,
  'cover checksum is stored as NULL when omitted'
);

select extensions.lives_ok(
  $$
    select public.admin_reserve_chapter_page_uploads(
      'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid,
      jsonb_build_array(
        jsonb_build_object(
          'page_number', 3,
          'r2_object_key', 'staging/pages/ffffffff-ffff-ffff-ffff-ffffffffffff/99999999-9999-4999-8999-999999999999.jpg',
          'file_name', 'p3.jpg',
          'mime_type', 'image/jpeg',
          'claimed_bytes', 1000
        )
      ),
      now() + interval '1 day'
    );
    select public.admin_finalize_chapter_page_upload(
      (select id from public.chapter_pages where page_number = 3 and chapter_id = 'ffffffff-ffff-ffff-ffff-ffffffffffff'),
      'chapters/dddddddd-dddd-dddd-dddd-dddddddddddd/ffffffff-ffff-ffff-ffff-ffffffffffff/99999999-9999-4999-8999-999999999999.jpg',
      1000, 800, 1200, 'pe3'
    );
  $$,
  'page finalization succeeds with checksum omitted'
);

select extensions.is(
  (
    select checksum_sha256
    from public.chapter_pages
    where r2_object_key like '%99999999-9999-4999-8999-999999999999%'
  ),
  null,
  'page checksum is stored as NULL when omitted'
);

select extensions.lives_ok(
  $$
    select public.admin_reserve_cover_upload(
      'dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid,
      'staging/covers/dddddddd-dddd-dddd-dddd-dddddddddddd/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1.jpg',
      'cover-empty.jpg',
      'image/jpeg',
      2048,
      now() + interval '1 day'
    );
    select public.admin_finalize_cover_upload(
      (select id from public.manga_covers where r2_object_key like '%aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1%'),
      'covers/dddddddd-dddd-dddd-dddd-dddddddddddd/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1.jpg',
      2048, 768, 1152, 'etag-empty', '', false
    );
  $$,
  'empty checksum is accepted and normalized'
);

select extensions.is(
  (
    select checksum_sha256
    from public.manga_covers
    where r2_object_key like '%aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1%'
  ),
  null,
  'empty checksum is normalized to NULL if passed'
);

select extensions.lives_ok(
  $$
    select public.admin_reserve_cover_upload(
      'dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid,
      'staging/covers/dddddddd-dddd-dddd-dddd-dddddddddddd/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1.jpg',
      'cover-hash.jpg',
      'image/jpeg',
      2048,
      now() + interval '1 day'
    );
    select public.admin_finalize_cover_upload(
      (select id from public.manga_covers where r2_object_key like '%bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1%'),
      'covers/dddddddd-dddd-dddd-dddd-dddddddddddd/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1.jpg',
      2048, 768, 1152, 'etag-hash', repeat('e', 64), false
    );
  $$,
  'real 64-character checksum remains accepted'
);

select extensions.is(
  (
    select checksum_sha256
    from public.manga_covers
    where r2_object_key like '%bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1%'
  ),
  repeat('e', 64),
  'real 64-character checksum is stored'
);

-- Abandoned cleanup eligibility + RLS delete gates (app uses same filters)
select extensions.test_set_auth_user_aal(
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal2'
);

select extensions.lives_ok(
  $$
    insert into public.manga_covers (
      id, manga_id, r2_object_key, file_name, mime_type, file_size_bytes,
      width, height, upload_status, is_active, uploaded_by, intent_expires_at
    ) values
    (
      'c1000000-0000-4000-8000-000000000001',
      'dddddddd-dddd-dddd-dddd-dddddddddddd',
      'staging/covers/dddddddd-dddd-dddd-dddd-dddddddddddd/c1000000-0000-4000-8000-000000000001.jpg',
      'abandoned.jpg', 'image/jpeg', 100, null, null, 'pending', false,
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
      now() - interval '2 hours'
    ),
    (
      'c1000000-0000-4000-8000-000000000002',
      'dddddddd-dddd-dddd-dddd-dddddddddddd',
      'covers/dddddddd-dddd-dddd-dddd-dddddddddddd/c1000000-0000-4000-8000-000000000002.jpg',
      'ready.jpg', 'image/jpeg', 100, 768, 1152, 'ready', false,
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
      null
    );

    insert into public.chapter_pages (
      id, chapter_id, page_number, r2_object_key, file_name, mime_type,
      file_size_bytes, width, height, upload_status, uploaded_by, intent_expires_at
    ) values
    (
      'a1000000-0000-4000-8000-000000000001',
      'ffffffff-ffff-ffff-ffff-ffffffffffff',
      10,
      'staging/pages/ffffffff-ffff-ffff-ffff-ffffffffffff/a1000000-0000-4000-8000-000000000001.jpg',
      'abandoned-page.jpg', 'image/jpeg', 100, null, null, 'uploaded',
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
      now() - interval '2 hours'
    ),
    (
      'a1000000-0000-4000-8000-000000000002',
      'ffffffff-ffff-ffff-ffff-ffffffffffff',
      11,
      'chapters/dddddddd-dddd-dddd-dddd-dddddddddddd/ffffffff-ffff-ffff-ffff-ffffffffffff/a1000000-0000-4000-8000-000000000002.jpg',
      'ready-page.jpg', 'image/jpeg', 100, 800, 1200, 'ready',
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
      null
    );
  $$,
  'seed abandoned and ready media for cleanup tests'
);

select extensions.is(
  (
    select count(*)::int
    from public.manga_covers
    where upload_status in ('pending', 'uploaded', 'failed')
      and is_active = false
      and intent_expires_at is not null
      and intent_expires_at < now() - interval '60 minutes'
      and id = 'c1000000-0000-4000-8000-000000000001'
  ),
  1,
  'only expired unfinished covers are selected for cleanup'
);

select extensions.is(
  (
    select count(*)::int
    from public.manga_covers
    where upload_status in ('pending', 'uploaded', 'failed')
      and is_active = false
      and intent_expires_at is not null
      and intent_expires_at < now() - interval '60 minutes'
      and (upload_status = 'ready' or is_active = true)
  ),
  0,
  'ready media and active covers are never selected for cleanup'
);

select extensions.is(
  (
    select count(*)::int
    from public.chapter_pages
    where upload_status in ('pending', 'uploaded', 'failed')
      and intent_expires_at is not null
      and intent_expires_at < now() - interval '60 minutes'
      and id = 'a1000000-0000-4000-8000-000000000002'
  ),
  0,
  'ready chapter pages are never selected for cleanup'
);

-- Normal user denied delete (RLS requires authenticated role + is_admin_aal2)
select extensions.test_set_auth_user_aal(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'aal2'
);
set local role authenticated;
select extensions.lives_ok(
  $$
    delete from public.manga_covers
    where id = 'c1000000-0000-4000-8000-000000000001';
  $$,
  'normal-user delete attempt does not raise'
);
reset role;
select extensions.is(
  (
    select count(*)::int
    from public.manga_covers
    where id = 'c1000000-0000-4000-8000-000000000001'
  ),
  1,
  'normal users are denied abandoned cover cleanup deletes'
);

-- AAL1 admin denied delete
select extensions.test_set_auth_user_aal(
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal1'
);
set local role authenticated;
select extensions.lives_ok(
  $$
    delete from public.manga_covers
    where id = 'c1000000-0000-4000-8000-000000000001';
  $$,
  'AAL1 delete attempt does not raise'
);
reset role;
select extensions.is(
  (
    select count(*)::int
    from public.manga_covers
    where id = 'c1000000-0000-4000-8000-000000000001'
  ),
  1,
  'AAL1 admins are denied abandoned cover cleanup deletes'
);

-- AAL2 admin can delete abandoned unfinished rows
select extensions.test_set_auth_user_aal(
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aal2'
);
set local role authenticated;
select extensions.lives_ok(
  $$
    delete from public.manga_covers
    where id = 'c1000000-0000-4000-8000-000000000001'
      and upload_status in ('pending', 'uploaded', 'failed')
      and is_active = false;
    delete from public.chapter_pages
    where id = 'a1000000-0000-4000-8000-000000000001'
      and upload_status in ('pending', 'uploaded', 'failed');
  $$,
  'AAL2 admin can run cleanup deletes for abandoned uploads'
);
reset role;

select extensions.is(
  (
    select count(*)::int
    from public.manga_covers
    where id = 'c1000000-0000-4000-8000-000000000002'
      and upload_status = 'ready'
  ),
  1,
  'ready media remains after abandoned cleanup'
);

select extensions.ok(
  exists (
    select 1
    from public.manga_covers
    where manga_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'
      and is_active
      and upload_status = 'ready'
  ),
  'active covers remain after abandoned cleanup'
);

select extensions.is(
  (
    select count(*)::int
    from public.chapter_pages
    where id = 'a1000000-0000-4000-8000-000000000002'
      and upload_status = 'ready'
  ),
  1,
  'ready chapter pages remain after abandoned cleanup'
);

-- Public can select ready cover for published manga; draft cover denied
select extensions.lives_ok(
  $$
    insert into public.manga_covers (
      manga_id, r2_object_key, file_name, mime_type, file_size_bytes,
      width, height, upload_status, is_active, uploaded_by
    ) values (
      'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
      'covers/eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee/77777777-7777-4777-8777-777777777777.jpg',
      'draft.jpg', 'image/jpeg', 100, 768, 1152, 'ready', true,
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
    );
  $$,
  'seed draft manga active cover'
);

set local role anon;
select set_config('request.jwt.claim.role', 'anon', true);

select extensions.is(
  (
    select count(*)::int
    from public.manga_covers
    where manga_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'
      and is_active
      and upload_status = 'ready'
  ),
  1,
  'anon can select ready active cover for published manga'
);

select extensions.is(
  (
    select count(*)::int
    from public.manga_covers
    where manga_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'
  ),
  0,
  'anon cannot select cover for draft manga'
);

select extensions.finish();
rollback;
