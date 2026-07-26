-- Task 14 pgTAP: consent, deletion markers, copyright intake, RLS

begin;

select extensions.plan(26);

create or replace function extensions.test_privacy_as_user(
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

create or replace function extensions.test_privacy_reset_auth()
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

create or replace function extensions.test_privacy_count_consent(p_viewer uuid, p_owner uuid)
returns int
language plpgsql
as $$
declare
  v_count int;
begin
  perform extensions.test_privacy_as_user(p_viewer);
  select count(*)::int into v_count
  from public.legal_consent_records
  where user_id = p_owner;
  perform extensions.test_privacy_reset_auth();
  return v_count;
end;
$$;

create or replace function extensions.test_privacy_count_deletion(p_viewer uuid, p_owner uuid)
returns int
language plpgsql
as $$
declare
  v_count int;
begin
  perform extensions.test_privacy_as_user(p_viewer);
  select count(*)::int into v_count
  from public.account_deletion_requests
  where user_id = p_owner;
  perform extensions.test_privacy_reset_auth();
  return v_count;
end;
$$;

select extensions.ok(
  exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'record_own_legal_consent'
      and p.prosecdef is false
      and exists (
        select 1
        from pg_catalog.unnest(p.proconfig) as cfg(value)
        where cfg.value = 'search_path='
           or cfg.value = 'search_path=""'
      )
  ),
  'record_own_legal_consent is SECURITY INVOKER with locked empty search_path'
);

select extensions.is(
  has_function_privilege('anon', 'public.record_own_legal_consent(text, text, text, text)', 'execute'),
  false,
  'anon cannot execute record_own_legal_consent'
);

select extensions.is(
  has_function_privilege(
    'authenticated',
    'public.mark_account_deletion_completed(uuid)',
    'execute'
  ),
  false,
  'authenticated cannot execute mark_account_deletion_completed'
);

select extensions.is(
  has_function_privilege(
    'anon',
    'public.submit_copyright_complaint(text, text, text, text, text, boolean, boolean, text)',
    'execute'
  ),
  false,
  'anon cannot execute submit_copyright_complaint'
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
      'a1111111-1111-4111-8111-111111111111',
      'authenticated', 'authenticated', 'privacy-user@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"privacyuser","display_name":"Privacy User"}'::jsonb,
      now(), now()
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      'a2222222-2222-4222-8222-222222222222',
      'authenticated', 'authenticated', 'privacy-other@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"privacyother","display_name":"Other User"}'::jsonb,
      now(), now()
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      'a3333333-3333-4333-8333-333333333333',
      'authenticated', 'authenticated', 'privacy-admin@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"privacyadmin","display_name":"Privacy Admin"}'::jsonb,
      now(), now()
    );
  $$,
  'seed privacy test auth users'
);

select extensions.lives_ok(
  $$
    insert into public.user_roles (user_id, role)
    values ('a3333333-3333-4333-8333-333333333333', 'admin')
    on conflict do nothing;
  $$,
  'seed privacy admin role'
);

select extensions.lives_ok(
  $$
    select extensions.test_privacy_as_user('a1111111-1111-4111-8111-111111111111');
    select public.record_own_legal_consent('terms', '2026-07-27', 'signup', 'req-1');
    select public.record_own_legal_consent('privacy', '2026-07-27', 'signup', 'req-1');
    select extensions.test_privacy_reset_auth();
  $$,
  'user can record own legal consent'
);

select extensions.is(
  (
    select count(*)::int
    from public.legal_consent_records
    where user_id = 'a1111111-1111-4111-8111-111111111111'
  ),
  2,
  'two consent rows stored for user'
);

select extensions.is(
  extensions.test_privacy_count_consent(
    'a2222222-2222-4222-8222-222222222222',
    'a1111111-1111-4111-8111-111111111111'
  ),
  0,
  'other user cannot select foreign consent rows'
);

select extensions.throws_ok(
  $$
    select extensions.test_privacy_as_user('a1111111-1111-4111-8111-111111111111');
    update public.legal_consent_records
    set document_version = 'tampered'
    where user_id = 'a1111111-1111-4111-8111-111111111111';
  $$,
  '42501',
  null,
  'authenticated cannot update consent rows (append-only)'
);

select extensions.test_privacy_reset_auth();

select extensions.throws_ok(
  $$
    select extensions.test_privacy_as_user('a1111111-1111-4111-8111-111111111111');
    delete from public.legal_consent_records
    where user_id = 'a1111111-1111-4111-8111-111111111111';
  $$,
  '42501',
  null,
  'authenticated cannot delete consent rows'
);

select extensions.test_privacy_reset_auth();

select extensions.lives_ok(
  $$
    select extensions.test_privacy_as_user('a1111111-1111-4111-8111-111111111111');
    select public.begin_own_account_deletion('del-1');
    select extensions.test_privacy_reset_auth();
  $$,
  'ordinary user can begin account deletion'
);

select extensions.is(
  (
    select count(*)::int
    from public.account_deletion_requests
    where user_id = 'a1111111-1111-4111-8111-111111111111'
      and status = 'in_progress'
  ),
  1,
  'one in-progress deletion request created'
);

select extensions.lives_ok(
  $$
    select extensions.test_privacy_as_user('a1111111-1111-4111-8111-111111111111');
    select public.begin_own_account_deletion('del-2');
    select extensions.test_privacy_reset_auth();
  $$,
  'begin_own_account_deletion is idempotent for in-progress requests'
);

select extensions.is(
  (
    select count(*)::int
    from public.account_deletion_requests
    where user_id = 'a1111111-1111-4111-8111-111111111111'
      and status = 'in_progress'
  ),
  1,
  'idempotent begin keeps a single in-progress row'
);

select extensions.throws_ok(
  $$
    select extensions.test_privacy_as_user('a3333333-3333-4333-8333-333333333333', 'aal2');
    select public.begin_own_account_deletion('admin-del');
  $$,
  '42501',
  null,
  'administrator cannot begin normal account deletion'
);

select extensions.test_privacy_reset_auth();

select extensions.is(
  extensions.test_privacy_count_deletion(
    'a2222222-2222-4222-8222-222222222222',
    'a1111111-1111-4111-8111-111111111111'
  ),
  0,
  'other user cannot select foreign deletion requests'
);

select extensions.lives_ok(
  $$
    insert into public.manga (
      id, slug, title, synopsis, author, manga_type, series_status,
      publication_status, created_by
    ) values (
      'b1111111-1111-4111-8111-111111111111',
      'privacy-catalogue-keep',
      'Privacy Catalogue Keep',
      'Synopsis for retention test',
      'Author',
      'manga',
      'ongoing',
      'published',
      'a2222222-2222-4222-8222-222222222222'
    );
  $$,
  'seed manga attributed to ordinary user'
);

select extensions.lives_ok(
  $$
    insert into public.ratings (user_id, manga_id, rating)
    values (
      'a2222222-2222-4222-8222-222222222222',
      'b1111111-1111-4111-8111-111111111111',
      5
    );
  $$,
  'seed rating owned by ordinary user'
);

select extensions.lives_ok(
  $$
    delete from auth.users
    where id = 'a2222222-2222-4222-8222-222222222222';
  $$,
  'deleting auth user cascades owned community rows'
);

select extensions.is(
  (
    select count(*)::int
    from public.ratings
    where manga_id = 'b1111111-1111-4111-8111-111111111111'
  ),
  0,
  'ratings cascade-deleted with profile'
);

select extensions.ok(
  exists (
    select 1
    from public.manga
    where id = 'b1111111-1111-4111-8111-111111111111'
      and created_by is null
  ),
  'catalogue content preserved with created_by nulled'
);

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
      'copy-1'
    );
    select extensions.test_privacy_reset_auth();
  $$,
  'service_role can submit copyright complaint'
);

select extensions.throws_ok(
  $$
    select set_config('role', 'anon', true);
    select count(*) from public.copyright_complaints;
  $$,
  '42501',
  null,
  'anon cannot select copyright complaints'
);

select extensions.test_privacy_reset_auth();

select extensions.throws_ok(
  $$
    select set_config('role', 'service_role', true);
    select public.submit_copyright_complaint(
      'Complainant',
      'rights@example.com',
      'Work',
      'Material',
      'https://example.com/x',
      false,
      true,
      null
    );
  $$,
  '22023',
  null,
  'copyright complaint requires good-faith statement'
);

select extensions.test_privacy_reset_auth();

select extensions.ok(
  public.is_reserved_username('privacy')
  and public.is_reserved_username('terms')
  and public.is_reserved_username('cookies')
  and public.is_reserved_username('copyright'),
  'legal route usernames are reserved'
);

select extensions.finish();

rollback;
