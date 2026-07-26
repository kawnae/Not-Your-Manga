-- Task 14 Security Advisor grant hardening (pgTAP)

begin;

select extensions.plan(31);

create or replace function extensions.test_privacy_grants_as_user(
  p_user_id uuid,
  p_aal text default 'aal1'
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
  perform set_config('request.jwt.claim.aal', p_aal, true);
  v_claims := json_build_object(
    'sub', p_user_id::text,
    'role', 'authenticated',
    'aal', p_aal
  );
  perform set_config('request.jwt.claims', v_claims::text, true);
end;
$$;

create or replace function extensions.test_privacy_grants_reset()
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

-- ---------------------------------------------------------------------------
-- search_path + definer/invoker posture
-- ---------------------------------------------------------------------------

select extensions.ok(
  exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'record_own_legal_consent'
      and p.prosecdef is false
      and exists (
        select 1 from pg_catalog.unnest(p.proconfig) as cfg(value)
        where cfg.value = 'search_path=' or cfg.value = 'search_path=""'
      )
  ),
  'record_own_legal_consent is SECURITY INVOKER with locked empty search_path'
);

select extensions.ok(
  exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'begin_own_account_deletion'
      and p.prosecdef is false
      and exists (
        select 1 from pg_catalog.unnest(p.proconfig) as cfg(value)
        where cfg.value = 'search_path=' or cfg.value = 'search_path=""'
      )
  ),
  'begin_own_account_deletion is SECURITY INVOKER with locked empty search_path'
);

select extensions.ok(
  exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'submit_copyright_complaint'
      and p.prosecdef is true
      and exists (
        select 1 from pg_catalog.unnest(p.proconfig) as cfg(value)
        where cfg.value = 'search_path=' or cfg.value = 'search_path=""'
      )
  ),
  'submit_copyright_complaint remains SECURITY DEFINER with locked empty search_path'
);

-- ---------------------------------------------------------------------------
-- Exact grants
-- ---------------------------------------------------------------------------

select extensions.is(
  has_function_privilege(
    'anon',
    'public.submit_copyright_complaint(text, text, text, text, text, boolean, boolean, text)',
    'execute'
  ),
  false,
  'anon cannot execute submit_copyright_complaint'
);

select extensions.is(
  has_function_privilege(
    'authenticated',
    'public.submit_copyright_complaint(text, text, text, text, text, boolean, boolean, text)',
    'execute'
  ),
  false,
  'authenticated cannot execute submit_copyright_complaint'
);

select extensions.is(
  has_function_privilege(
    'service_role',
    'public.submit_copyright_complaint(text, text, text, text, text, boolean, boolean, text)',
    'execute'
  ),
  true,
  'service_role can execute submit_copyright_complaint'
);

select extensions.is(
  has_function_privilege(
    'anon',
    'public.admin_begin_account_deletion_assist(uuid, text)',
    'execute'
  ),
  false,
  'anon cannot execute admin_begin_account_deletion_assist'
);

select extensions.is(
  has_function_privilege(
    'authenticated',
    'public.admin_begin_account_deletion_assist(uuid, text)',
    'execute'
  ),
  false,
  'authenticated cannot execute admin_begin_account_deletion_assist'
);

select extensions.is(
  has_function_privilege(
    'service_role',
    'public.admin_begin_account_deletion_assist(uuid, text)',
    'execute'
  ),
  false,
  'service_role cannot execute deferred admin_begin_account_deletion_assist'
);

select extensions.is(
  has_function_privilege(
    'public',
    'public.admin_begin_account_deletion_assist(uuid, text)',
    'execute'
  ),
  false,
  'PUBLIC cannot execute admin_begin_account_deletion_assist'
);

select extensions.is(
  (
    select count(*)::int
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'admin_begin_account_deletion_assist'
  ),
  1,
  'exactly one admin_begin_account_deletion_assist overload exists'
);

select extensions.ok(
  exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'admin_begin_account_deletion_assist'
      and pg_catalog.pg_get_function_identity_arguments(p.oid)
        = 'p_target_user_id uuid, p_request_id text'
      and p.prosecdef is true
      and exists (
        select 1
        from pg_catalog.unnest(p.proconfig) as cfg(value)
        where cfg.value = 'search_path='
           or cfg.value = 'search_path=""'
      )
  ),
  'admin_begin_account_deletion_assist keeps SECURITY DEFINER and locked search_path'
);

select extensions.ok(
  not exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) as acl
    join pg_catalog.pg_roles r on r.oid = acl.grantee
    where n.nspname = 'public'
      and p.proname = 'admin_begin_account_deletion_assist'
      and acl.privilege_type = 'EXECUTE'
      and r.rolname in ('anon', 'authenticated', 'service_role')
  ),
  'proacl has no EXECUTE grant for anon/authenticated/service_role'
);

-- Simulate remote default-privilege residue (service_role=X) and confirm revoke clears it.
select extensions.lives_ok(
  $$
    grant execute on function public.admin_begin_account_deletion_assist(uuid, text)
      to service_role;
  $$,
  'can temporarily grant service_role execute to simulate remote default ACL'
);

select extensions.is(
  has_function_privilege(
    'service_role',
    'public.admin_begin_account_deletion_assist(uuid, text)',
    'execute'
  ),
  true,
  'temporary service_role grant is visible to has_function_privilege'
);

select extensions.lives_ok(
  $$
    revoke all on function public.admin_begin_account_deletion_assist(uuid, text)
      from service_role;
    revoke execute on function public.admin_begin_account_deletion_assist(uuid, text)
      from service_role;
  $$,
  'explicit service_role revoke matches the remedial migration'
);

select extensions.is(
  has_function_privilege(
    'service_role',
    'public.admin_begin_account_deletion_assist(uuid, text)',
    'execute'
  ),
  false,
  'service_role execute remains revoked after remedial revoke'
);

select extensions.is(
  has_function_privilege(
    'authenticated',
    'public.begin_own_account_deletion(text)',
    'execute'
  ),
  true,
  'authenticated can execute begin_own_account_deletion (invoker + RLS)'
);

select extensions.is(
  has_function_privilege(
    'anon',
    'public.begin_own_account_deletion(text)',
    'execute'
  ),
  false,
  'anon cannot execute begin_own_account_deletion'
);

select extensions.is(
  has_function_privilege(
    'authenticated',
    'public.record_own_legal_consent(text, text, text, text)',
    'execute'
  ),
  true,
  'authenticated can execute record_own_legal_consent (invoker + RLS)'
);

select extensions.is(
  has_function_privilege(
    'anon',
    'public.record_own_legal_consent(text, text, text, text)',
    'execute'
  ),
  false,
  'anon cannot execute record_own_legal_consent'
);

-- ---------------------------------------------------------------------------
-- Seed + behavioural checks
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
      'c1111111-1111-4111-8111-111111111111',
      'authenticated', 'authenticated', 'grants-user@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"grantsuser","display_name":"Grants User"}'::jsonb,
      now(), now()
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      'c2222222-2222-4222-8222-222222222222',
      'authenticated', 'authenticated', 'grants-other@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"grantsother","display_name":"Grants Other"}'::jsonb,
      now(), now()
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      'c3333333-3333-4333-8333-333333333333',
      'authenticated', 'authenticated', 'grants-admin@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"grantsadmin","display_name":"Grants Admin"}'::jsonb,
      now(), now()
    );
  $$,
  'seed grants-hardening auth users'
);

select extensions.lives_ok(
  $$
    insert into public.user_roles (user_id, role)
    values ('c3333333-3333-4333-8333-333333333333', 'admin')
    on conflict do nothing;
  $$,
  'seed grants-hardening admin role'
);

select extensions.lives_ok(
  $$
    select extensions.test_privacy_grants_as_user('c1111111-1111-4111-8111-111111111111');
    select public.record_own_legal_consent('terms', '2026-07-27', 'onboarding', 'g-1');
    select public.begin_own_account_deletion('g-del-1');
    select extensions.test_privacy_grants_reset();
  $$,
  'own consent and deletion marker still work for ordinary user'
);

select extensions.throws_ok(
  $$
    select extensions.test_privacy_grants_as_user('c3333333-3333-4333-8333-333333333333', 'aal2');
    select public.begin_own_account_deletion('admin-blocked');
  $$,
  '42501',
  null,
  'administrator cannot begin normal account deletion'
);

select extensions.test_privacy_grants_reset();

select extensions.throws_ok(
  $$
    select extensions.test_privacy_grants_as_user('c1111111-1111-4111-8111-111111111111');
    select public.admin_begin_account_deletion_assist(
      'c2222222-2222-4222-8222-222222222222',
      'assist'
    );
  $$,
  '42501',
  null,
  'authenticated cannot execute admin-assisted deletion RPC'
);

select extensions.test_privacy_grants_reset();

select extensions.throws_ok(
  $$
    select set_config('role', 'anon', true);
    select public.submit_copyright_complaint(
      'Complainant',
      'rights@example.com',
      'Work',
      'Material',
      'https://example.com/x',
      true,
      true,
      null
    );
  $$,
  '42501',
  null,
  'anon cannot execute privileged copyright RPC directly'
);

select extensions.test_privacy_grants_reset();

select extensions.throws_ok(
  $$
    select extensions.test_privacy_grants_as_user('c1111111-1111-4111-8111-111111111111');
    select public.submit_copyright_complaint(
      'Complainant',
      'rights@example.com',
      'Work',
      'Material',
      'https://example.com/x',
      true,
      true,
      null
    );
  $$,
  '42501',
  null,
  'authenticated cannot execute privileged copyright RPC directly'
);

select extensions.test_privacy_grants_reset();

select extensions.lives_ok(
  $$
    select set_config('role', 'service_role', true);
    select public.submit_copyright_complaint(
      'Complainant',
      'rights@example.com',
      'Original Work Title',
      'Chapter page on site',
      'https://app.example.com/manga/demo/chapter/1',
      true,
      true,
      'svc-1'
    );
    select extensions.test_privacy_grants_reset();
  $$,
  'service_role can submit copyright complaint (server path)'
);

select extensions.throws_ok(
  $$
    select extensions.test_privacy_grants_as_user('c1111111-1111-4111-8111-111111111111');
    select count(*) from public.copyright_complaints;
  $$,
  '42501',
  null,
  'authenticated cannot read copyright complaints'
);

select extensions.test_privacy_grants_reset();

select extensions.ok(
  exists (
    select 1
    from public.account_deletion_requests
    where user_id = 'c1111111-1111-4111-8111-111111111111'
      and status = 'in_progress'
  ),
  'own deletion request retained for application Auth-delete step'
);

select extensions.finish();

rollback;
