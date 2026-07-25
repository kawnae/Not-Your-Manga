-- Security Advisor hardening: profile helpers + handle_new_user grants

begin;

select extensions.plan(11);

-- ---------------------------------------------------------------------------
-- search_path locked (empty) on all three functions
-- ---------------------------------------------------------------------------

select extensions.ok(
  exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'is_reserved_username'
      and p.proconfig is not null
      and exists (
        select 1
        from pg_catalog.unnest(p.proconfig) as cfg(value)
        where cfg.value = 'search_path='
           or cfg.value = 'search_path=""'
      )
  ),
  'is_reserved_username has locked empty search_path'
);

select extensions.ok(
  exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'set_profiles_updated_at'
      and p.proconfig is not null
      and exists (
        select 1
        from pg_catalog.unnest(p.proconfig) as cfg(value)
        where cfg.value = 'search_path='
           or cfg.value = 'search_path=""'
      )
  ),
  'set_profiles_updated_at has locked empty search_path'
);

select extensions.ok(
  exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'handle_new_user'
      and p.prosecdef is true
      and p.proconfig is not null
      and exists (
        select 1
        from pg_catalog.unnest(p.proconfig) as cfg(value)
        where cfg.value = 'search_path='
           or cfg.value = 'search_path=""'
      )
  ),
  'handle_new_user is SECURITY DEFINER with locked empty search_path'
);

-- ---------------------------------------------------------------------------
-- Direct EXECUTE denied for browser roles
-- ---------------------------------------------------------------------------

select extensions.is(
  has_function_privilege('anon', 'public.handle_new_user()', 'execute'),
  false,
  'anon cannot execute handle_new_user'
);

select extensions.is(
  has_function_privilege('authenticated', 'public.handle_new_user()', 'execute'),
  false,
  'authenticated cannot execute handle_new_user'
);

select extensions.ok(
  has_function_privilege('supabase_auth_admin', 'public.handle_new_user()', 'execute'),
  'supabase_auth_admin can execute handle_new_user for auth.users trigger'
);

-- ---------------------------------------------------------------------------
-- Signup trigger still seeds public.profiles
-- ---------------------------------------------------------------------------

select extensions.lives_ok(
  $$
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at
    ) values (
      '00000000-0000-0000-0000-000000000000',
      '11111111-1111-4111-8111-111111111111',
      'authenticated',
      'authenticated',
      'signup-security@example.com',
      crypt('password', gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"sec_user","display_name":"Security User"}'::jsonb,
      now(),
      now()
    );
  $$,
  'auth.users insert with username metadata succeeds'
);

select extensions.is(
  (
    select username
    from public.profiles
    where id = '11111111-1111-4111-8111-111111111111'
  ),
  'sec_user',
  'handle_new_user trigger seeds profile username'
);

select extensions.is(
  (
    select display_name
    from public.profiles
    where id = '11111111-1111-4111-8111-111111111111'
  ),
  'Security User',
  'handle_new_user trigger seeds profile display_name'
);

-- Google-style signup (no username/display_name metadata) still creates a row
select extensions.lives_ok(
  $$
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at
    ) values (
      '00000000-0000-0000-0000-000000000000',
      '22222222-2222-4222-8222-222222222222',
      'authenticated',
      'authenticated',
      'google-security@example.com',
      crypt('password', gen_salt('bf')),
      now(),
      '{"provider":"google","providers":["google"]}'::jsonb,
      '{"full_name":"Google Reader","avatar_url":"https://example.com/a.png"}'::jsonb,
      now(),
      now()
    );
  $$,
  'auth.users insert without username metadata succeeds (Google-style)'
);

select extensions.ok(
  exists (
    select 1
    from public.profiles
    where id = '22222222-2222-4222-8222-222222222222'
      and username is null
      and display_name is null
  ),
  'Google-style signup creates incomplete profile for onboarding'
);

select extensions.finish();

rollback;
