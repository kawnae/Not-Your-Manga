-- Profile-media pointers are private trusted-server state.

begin;

select extensions.plan(9);

select extensions.has_table('public', 'profile_media', 'profile media pointers exist');
select extensions.ok(
  (select relrowsecurity and relforcerowsecurity
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'profile_media'),
  'profile media forces RLS'
);
select extensions.ok(not has_table_privilege('anon', 'public.profile_media', 'SELECT'), 'anonymous users cannot read object pointers');
select extensions.ok(not has_table_privilege('authenticated', 'public.profile_media', 'SELECT'), 'authenticated users cannot read object pointers');
select extensions.ok(not has_table_privilege('anon', 'public.profile_media', 'INSERT'), 'anonymous users cannot create object pointers');
select extensions.ok(not has_table_privilege('authenticated', 'public.profile_media', 'INSERT'), 'authenticated users cannot create object pointers');
select extensions.is(
  (select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'profile_media'),
  0,
  'profile media exposes no browser policy'
);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  '00000000-0000-0000-0000-000000000000',
  '91111111-1111-4111-8111-111111111111',
  'authenticated', 'authenticated', 'media-owner@example.com',
  crypt('password-password', gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"username":"media_owner"}'::jsonb, now(), now()
);

select extensions.lives_ok(
  $$insert into public.profile_media (user_id, avatar_object_key, cover_object_key)
    values (
      '91111111-1111-4111-8111-111111111111',
      'profiles/91111111-1111-4111-8111-111111111111/avatars/v1.png',
      'profiles/91111111-1111-4111-8111-111111111111/covers/v1.webp'
    )$$,
  'trusted server can store owned profile-media keys'
);

select extensions.throws_ok(
  $$update public.profile_media
    set avatar_object_key = 'profiles/92222222-2222-4222-8222-222222222222/avatars/foreign.png'
    where user_id = '91111111-1111-4111-8111-111111111111'$$,
  '23514',
  null,
  'database constraint rejects a foreign user prefix'
);

select extensions.finish();
rollback;
