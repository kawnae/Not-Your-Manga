-- Reading progress page_offset_ratio + ownership RLS (hotfix)

begin;

select extensions.plan(16);

create or replace function extensions.test_rp_as_user(p_user_id uuid)
returns void
language plpgsql
as $$
declare
  v_claims json;
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claim.aal', 'aal1', true);
  v_claims := json_build_object(
    'sub', p_user_id::text,
    'role', 'authenticated',
    'aal', 'aal1'
  );
  perform set_config('request.jwt.claims', v_claims::text, true);
end;
$$;

create or replace function extensions.test_rp_reset_auth()
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', '', true);
  perform set_config('request.jwt.claim.aal', '', true);
  perform set_config('request.jwt.claims', '', true);
end;
$$;

create or replace function extensions.test_rp_count_progress_as(
  p_viewer uuid,
  p_role text default 'authenticated'
)
returns int
language plpgsql
as $$
declare
  v_count int;
begin
  if p_role = 'anon' then
    perform set_config('role', 'anon', true);
    perform set_config('request.jwt.claim.role', 'anon', true);
    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  else
    perform extensions.test_rp_as_user(p_viewer);
  end if;

  begin
    select count(*)::int into v_count from public.reading_progress;
  exception
    when insufficient_privilege then
      v_count := 0;
  end;

  perform extensions.test_rp_reset_auth();
  return v_count;
end;
$$;

select extensions.ok(
  exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'reading_progress'
      and column_name = 'page_offset_ratio'
  ),
  'reading_progress.page_offset_ratio exists'
);

select extensions.ok(
  exists (
    select 1
    from pg_constraint
    where conname = 'reading_progress_page_offset_ratio_range'
      and conrelid = 'public.reading_progress'::regclass
  ),
  'page_offset_ratio has a 0–1 check constraint'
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
      'd1111111-1111-4111-8111-111111111111',
      'authenticated', 'authenticated', 'rp-user@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"rpuser","display_name":"RP User"}'::jsonb,
      now(), now()
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      'd2222222-2222-4222-8222-222222222222',
      'authenticated', 'authenticated', 'rp-other@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"rpother","display_name":"RP Other"}'::jsonb,
      now(), now()
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      'd3333333-3333-4333-8333-333333333333',
      'authenticated', 'authenticated', 'rp-suspended@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"rpsusp","display_name":"RP Suspended"}'::jsonb,
      now(), now()
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      'd4444444-4444-4444-8444-444444444444',
      'authenticated', 'authenticated', 'rp-banned@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"rpbanned","display_name":"RP Banned"}'::jsonb,
      now(), now()
    );

    insert into public.profiles (id, username, display_name)
    values
      ('d1111111-1111-4111-8111-111111111111', 'rpuser', 'RP User'),
      ('d2222222-2222-4222-8222-222222222222', 'rpother', 'RP Other'),
      ('d3333333-3333-4333-8333-333333333333', 'rpsusp', 'RP Suspended'),
      ('d4444444-4444-4444-8444-444444444444', 'rpbanned', 'RP Banned')
    on conflict (id) do update
      set username = excluded.username,
          display_name = excluded.display_name;

    insert into public.manga (
      id, slug, title, synopsis, author, manga_type,
      series_status, publication_status, published_at
    ) values (
      'e1111111-1111-4111-8111-111111111111',
      'rp-test-manga',
      'RP Test Manga',
      'Synopsis',
      'Author',
      'manga',
      'ongoing',
      'published',
      now()
    );

    insert into public.chapters (
      id, manga_id, chapter_number, publication_status, published_at
    ) values (
      'e2222222-2222-4222-8222-222222222222',
      'e1111111-1111-4111-8111-111111111111',
      1,
      'published',
      now()
    );

    insert into public.chapter_pages (
      id, chapter_id, page_number, r2_object_key, file_name, mime_type,
      file_size_bytes, width, height, upload_status
    ) values (
      'e3333333-3333-4333-8333-333333333333',
      'e2222222-2222-4222-8222-222222222222',
      1,
      'pages/rp-test.jpg',
      'rp-test.jpg',
      'image/jpeg',
      10,
      800,
      1200,
      'ready'
    );
  $$,
  'seed reading-progress fixture users and published chapter'
);

select extensions.lives_ok(
  $$
    insert into public.reading_progress (
      user_id, chapter_id, last_page_number, completed
    ) values (
      'd1111111-1111-4111-8111-111111111111',
      'e2222222-2222-4222-8222-222222222222',
      1,
      false
    );
  $$,
  'progress insert without page_offset_ratio uses the default'
);

select extensions.is(
  (
    select page_offset_ratio
    from public.reading_progress
    where user_id = 'd1111111-1111-4111-8111-111111111111'
      and chapter_id = 'e2222222-2222-4222-8222-222222222222'
  ),
  0::double precision,
  'default page_offset_ratio is 0'
);

select extensions.throws_ok(
  $$
    update public.reading_progress
    set page_offset_ratio = 1.5
    where user_id = 'd1111111-1111-4111-8111-111111111111'
      and chapter_id = 'e2222222-2222-4222-8222-222222222222';
  $$,
  '23514',
  null,
  'page_offset_ratio above 1 is rejected'
);

select extensions.throws_ok(
  $$
    update public.reading_progress
    set page_offset_ratio = -0.1
    where user_id = 'd1111111-1111-4111-8111-111111111111'
      and chapter_id = 'e2222222-2222-4222-8222-222222222222';
  $$,
  '23514',
  null,
  'page_offset_ratio below 0 is rejected'
);

select extensions.lives_ok(
  $$
    update public.reading_progress
    set page_offset_ratio = 0.42
    where user_id = 'd1111111-1111-4111-8111-111111111111'
      and chapter_id = 'e2222222-2222-4222-8222-222222222222';
  $$,
  'valid page_offset_ratio updates succeed'
);

select extensions.is(
  extensions.test_rp_count_progress_as('d1111111-1111-4111-8111-111111111111'),
  1,
  'owner can select own reading progress'
);

select extensions.is(
  extensions.test_rp_count_progress_as('d2222222-2222-4222-8222-222222222222'),
  0,
  'other authenticated users cannot read someone else''s progress'
);

select extensions.is(
  extensions.test_rp_count_progress_as(
    '00000000-0000-0000-0000-000000000000',
    'anon'
  ),
  0,
  'anonymous role cannot select reading_progress'
);

select extensions.lives_ok(
  $$
    select extensions.test_rp_as_user('d2222222-2222-4222-8222-222222222222');
    insert into public.reading_progress (
      user_id, chapter_id, last_page_number, page_offset_ratio, completed
    ) values (
      'd2222222-2222-4222-8222-222222222222',
      'e2222222-2222-4222-8222-222222222222',
      1,
      0.55,
      false
    );
    select extensions.test_rp_reset_auth();
  $$,
  'active user can insert own progress with page_offset_ratio'
);

select extensions.lives_ok(
  $$
    insert into public.user_moderation_status (
      user_id, status, reason_code, internal_note, suspended_until, updated_by
    ) values (
      'd3333333-3333-4333-8333-333333333333',
      'suspended',
      'spam',
      'test suspension',
      now() + interval '2 days',
      'd1111111-1111-4111-8111-111111111111'
    )
    on conflict (user_id) do update
      set status = excluded.status,
          suspended_until = excluded.suspended_until,
          reason_code = excluded.reason_code;
  $$,
  'seed suspended moderation status'
);

select extensions.throws_ok(
  $$
    select extensions.test_rp_as_user('d3333333-3333-4333-8333-333333333333');
    insert into public.reading_progress (
      user_id, chapter_id, last_page_number, page_offset_ratio, completed
    ) values (
      'd3333333-3333-4333-8333-333333333333',
      'e2222222-2222-4222-8222-222222222222',
      1,
      0.1,
      false
    );
  $$,
  '42501',
  null,
  'suspended user cannot insert reading progress'
);

select extensions.test_rp_reset_auth();

select extensions.lives_ok(
  $$
    insert into public.user_moderation_status (
      user_id, status, reason_code, internal_note, suspended_until, updated_by
    ) values (
      'd4444444-4444-4444-8444-444444444444',
      'banned',
      'abuse',
      'test ban',
      null,
      'd1111111-1111-4111-8111-111111111111'
    )
    on conflict (user_id) do update
      set status = excluded.status,
          suspended_until = null,
          reason_code = excluded.reason_code;
  $$,
  'seed banned moderation status'
);

select extensions.throws_ok(
  $$
    select extensions.test_rp_as_user('d4444444-4444-4444-8444-444444444444');
    insert into public.reading_progress (
      user_id, chapter_id, last_page_number, page_offset_ratio, completed
    ) values (
      'd4444444-4444-4444-8444-444444444444',
      'e2222222-2222-4222-8222-222222222222',
      1,
      0.1,
      false
    );
  $$,
  '42501',
  null,
  'banned user cannot insert reading progress'
);

select extensions.test_rp_reset_auth();

select extensions.finish();
rollback;
