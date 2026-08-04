begin;

select extensions.plan(8);

select extensions.ok(
  not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'display_name'
  ),
  'profiles.display_name has been removed'
);

select extensions.ok(
  not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_display_name_length'
  ),
  'profiles_display_name_length constraint has been removed'
);

select extensions.ok(
  exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'profiles'
      and policyname = 'profiles_select_complete_anon'
      and qual ilike '%username is not null%'
  ),
  'anonymous public-profile policy uses username completeness'
);

select extensions.ok(
  exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'profiles'
      and policyname = 'profiles_select_authenticated'
      and qual ilike '%username is not null%'
  ),
  'authenticated public-profile policy uses username completeness'
);

select extensions.is(
  has_column_privilege('authenticated', 'public.profiles', 'username', 'update'),
  true,
  'authenticated can still update username'
);

select extensions.is(
  has_function_privilege('anon', 'public.handle_new_user()', 'execute'),
  false,
  'anon still cannot execute handle_new_user directly'
);

select extensions.lives_ok(
  $$
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at
    ) values (
      '00000000-0000-0000-0000-000000000000',
      '33333333-3333-4333-8333-333333333333',
      'authenticated',
      'authenticated',
      'username-only@example.com',
      crypt('password', gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"onlyuser","display_name":"legacy ignored"}'::jsonb,
      now(),
      now()
    );
  $$,
  'signup trigger accepts username-only profile seeding'
);

select extensions.is(
  (
    select username
    from public.profiles
    where id = '33333333-3333-4333-8333-333333333333'
  ),
  'onlyuser',
  'handle_new_user seeds only the username field'
);

select extensions.finish();

rollback;
