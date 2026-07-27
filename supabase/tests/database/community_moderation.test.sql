-- Task 15 pgTAP: community moderation schema, RLS, helpers, RPCs

begin;

select extensions.plan(63);

create or replace function extensions.test_mod_as_user(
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

create or replace function extensions.test_mod_reset_auth()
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

create or replace function extensions.test_mod_count_comments_as(
  p_viewer uuid,
  p_comment_id uuid,
  p_role text default 'authenticated',
  p_aal text default 'aal1'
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
    perform extensions.test_mod_as_user(p_viewer, p_aal);
  end if;

  select count(*)::int into v_count
  from public.comments
  where id = p_comment_id;

  perform extensions.test_mod_reset_auth();
  return v_count;
end;
$$;

create or replace function extensions.test_mod_count_actions_as(p_viewer uuid)
returns int
language plpgsql
as $$
declare
  v_count int;
begin
  perform extensions.test_mod_as_user(p_viewer, 'aal1');
  select count(*)::int into v_count from public.moderation_actions;
  perform extensions.test_mod_reset_auth();
  return v_count;
end;
$$;

select extensions.has_table('public', 'user_moderation_status', 'user_moderation_status exists');
select extensions.has_table('public', 'moderation_actions', 'moderation_actions exists');

select extensions.ok(
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'comments'
      and column_name = 'deleted_at'
  ),
  'comments.deleted_at exists'
);

select extensions.ok(
  (
    select pg_get_constraintdef(c.oid)
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'comments'
      and c.conname = 'comments_status_supported'
  ) like '%deleted_by_user%'
    and (
      select pg_get_constraintdef(c.oid)
      from pg_constraint c
      join pg_class t on t.oid = c.conrelid
      join pg_namespace n on n.oid = t.relnamespace
      where n.nspname = 'public'
        and t.relname = 'comments'
        and c.conname = 'comments_status_supported'
    ) like '%removed_by_moderator%',
  'comments status supports deleted_by_user and removed_by_moderator'
);

-- Hardened Task 15 helpers: DEFINER lives in private; public RPC is INVOKER.
select extensions.ok(
  exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and p.proname = 'user_has_admin_role'
      and p.prosecdef
      and exists (
        select 1 from pg_catalog.unnest(p.proconfig) as cfg(value)
        where cfg.value = 'search_path=' or cfg.value = 'search_path=""'
      )
  ),
  'private.user_has_admin_role is SECURITY DEFINER with locked search_path'
);

select extensions.ok(
  exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and p.proname = 'is_user_community_active'
      and p.pronargs = 0
      and p.prosecdef
      and exists (
        select 1 from pg_catalog.unnest(p.proconfig) as cfg(value)
        where cfg.value = 'search_path=' or cfg.value = 'search_path=""'
      )
  ),
  'private.is_user_community_active() is SECURITY DEFINER with locked search_path'
);

select extensions.ok(
  not exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'is_user_banned',
        'is_user_suspended',
        'is_user_community_active',
        'is_user_active',
        'user_has_admin_role',
        'count_admin_roles',
        '_get_own_moderation_row'
      )
  ),
  'no Task 15 moderation helpers remain in public'
);

select extensions.ok(
  exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'get_own_community_access'
      and p.pronargs = 0
      and not p.prosecdef
  ),
  'public.get_own_community_access() is SECURITY INVOKER'
);

select extensions.is(
  has_function_privilege('anon', 'public.get_own_community_access()', 'execute'),
  false,
  'anon cannot execute get_own_community_access'
);

select extensions.is(
  has_function_privilege(
    'anon',
    'public.admin_moderate_comment(uuid, text, text, text, text)',
    'execute'
  ),
  false,
  'anon cannot execute admin_moderate_comment'
);

select extensions.is(
  has_function_privilege('authenticated', 'public.get_own_community_access()', 'execute'),
  true,
  'authenticated can execute get_own_community_access'
);

-- Private grants are minimal: only RLS / admin RPC / own-access helpers.
select extensions.is(
  has_function_privilege('authenticated', 'private.is_user_community_active()', 'execute'),
  true,
  'authenticated can execute private.is_user_community_active() for RLS'
);

select extensions.is(
  has_function_privilege('authenticated', 'private.is_user_banned(uuid)', 'execute'),
  false,
  'authenticated cannot execute private.is_user_banned(uuid)'
);

select extensions.is(
  has_function_privilege('authenticated', 'private.is_user_suspended(uuid)', 'execute'),
  false,
  'authenticated cannot execute private.is_user_suspended(uuid)'
);

select extensions.is(
  has_function_privilege('authenticated', 'private.is_user_community_active(uuid)', 'execute'),
  false,
  'authenticated cannot execute private.is_user_community_active(uuid)'
);

select extensions.is(
  has_function_privilege('authenticated', 'private.is_user_active(uuid)', 'execute'),
  false,
  'authenticated cannot execute private.is_user_active(uuid)'
);

select extensions.is(
  has_function_privilege('authenticated', 'private.is_user_banned()', 'execute'),
  false,
  'authenticated cannot execute private.is_user_banned()'
);

select extensions.is(
  has_function_privilege('authenticated', 'private.user_has_admin_role(uuid)', 'execute'),
  true,
  'authenticated can execute private.user_has_admin_role for admin RPC'
);

select extensions.is(
  has_function_privilege('authenticated', 'private.count_admin_roles()', 'execute'),
  true,
  'authenticated can execute private.count_admin_roles for admin RPC'
);

select extensions.is(
  has_function_privilege('authenticated', 'private.get_own_community_access_row()', 'execute'),
  true,
  'authenticated can execute private.get_own_community_access_row for INVOKER wrapper'
);

-- private is not an exposed API schema (config default: public, graphql_public)
select extensions.ok(
  not exists (
    select 1
    from pg_catalog.pg_namespace n
    where n.nspname = 'private'
      and has_schema_privilege('anon', n.oid, 'usage')
  ),
  'anon has no USAGE on private schema'
);

select extensions.ok(
  (
    select count(*)::int
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and p.proname = 'is_user_community_active'
  ) = 2,
  'private.is_user_community_active has no-arg and uuid overloads only'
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
      'b1111111-1111-4111-8111-111111111111',
      'authenticated', 'authenticated', 'mod-user@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"moduser","display_name":"Mod User"}'::jsonb,
      now(), now()
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      'b2222222-2222-4222-8222-222222222222',
      'authenticated', 'authenticated', 'mod-other@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"modother","display_name":"Other User"}'::jsonb,
      now(), now()
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      'b3333333-3333-4333-8333-333333333333',
      'authenticated', 'authenticated', 'mod-admin@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"modadmin","display_name":"Mod Admin"}'::jsonb,
      now(), now()
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      'b4444444-4444-4444-8444-444444444444',
      'authenticated', 'authenticated', 'mod-admin2@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"modadmin2","display_name":"Mod Admin 2"}'::jsonb,
      now(), now()
    );

    insert into public.profiles (id, username, display_name)
    values
      ('b1111111-1111-4111-8111-111111111111', 'moduser', 'Mod User'),
      ('b2222222-2222-4222-8222-222222222222', 'modother', 'Other User'),
      ('b3333333-3333-4333-8333-333333333333', 'modadmin', 'Mod Admin'),
      ('b4444444-4444-4444-8444-444444444444', 'modadmin2', 'Mod Admin 2')
    on conflict (id) do update
      set username = excluded.username,
          display_name = excluded.display_name;

    insert into public.user_roles (user_id, role)
    values
      ('b3333333-3333-4333-8333-333333333333', 'admin'),
      ('b4444444-4444-4444-8444-444444444444', 'admin')
    on conflict do nothing;

    insert into public.manga (
      id, slug, title, synopsis, author, artist, manga_type,
      series_status, publication_status, published_at, created_by
    ) values (
      'c1111111-1111-4111-8111-111111111111',
      'mod-test-manga',
      'Mod Test Manga',
      'Synopsis',
      'Author',
      'Artist',
      'manga',
      'ongoing',
      'published',
      now(),
      'b3333333-3333-4333-8333-333333333333'
    );
  $$,
  'seed moderation users and published manga'
);

select extensions.is(
  private.is_user_community_active('b1111111-1111-4111-8111-111111111111'),
  true,
  'user without sanction row is community-active'
);

select extensions.is(
  private.user_has_admin_role('b4444444-4444-4444-8444-444444444444'),
  true,
  'user_has_admin_role sees other admin despite own-row RLS'
);

-- Own safe status readable via INVOKER public RPC
select extensions.test_mod_as_user('b1111111-1111-4111-8111-111111111111', 'aal1');
select extensions.results_eq(
  $$
    select status, restricted, suspended_until is null
    from public.get_own_community_access();
  $$,
  $$ values ('active'::text, false, true) $$,
  'own safe community status is readable'
);
select extensions.test_mod_reset_auth();

-- Authenticated cannot probe another user via private uuid helpers
select extensions.throws_ok(
  $$
    select extensions.test_mod_as_user('b1111111-1111-4111-8111-111111111111', 'aal1');
    select private.is_user_banned('b2222222-2222-4222-8222-222222222222');
  $$,
  '42501',
  null,
  'users cannot probe another user moderation status via private uuid helper'
);

select extensions.test_mod_reset_auth();

select extensions.lives_ok(
  $$
    insert into public.user_moderation_status (
      user_id, status, reason_code, internal_note, suspended_until, updated_by
    ) values (
      'b1111111-1111-4111-8111-111111111111',
      'suspended',
      'spam',
      'temporary',
      now() - interval '1 hour',
      'b3333333-3333-4333-8333-333333333333'
    );
  $$,
  'insert expired suspension row'
);

select extensions.is(
  private.is_user_suspended('b1111111-1111-4111-8111-111111111111'),
  false,
  'expired suspension is not treated as suspended'
);

select extensions.is(
  private.is_user_community_active('b1111111-1111-4111-8111-111111111111'),
  true,
  'expired suspension still community-active'
);

select extensions.lives_ok(
  $$
    update public.user_moderation_status
    set suspended_until = now() + interval '2 days'
    where user_id = 'b1111111-1111-4111-8111-111111111111';
  $$,
  'extend suspension into the future'
);

select extensions.is(
  private.is_user_suspended('b1111111-1111-4111-8111-111111111111'),
  true,
  'active suspension detected'
);

select extensions.is(
  private.is_user_community_active('b1111111-1111-4111-8111-111111111111'),
  false,
  'active suspension blocks community writes'
);

select extensions.throws_ok(
  $$
    select extensions.test_mod_as_user('b1111111-1111-4111-8111-111111111111', 'aal1');
    insert into public.comments (user_id, manga_id, body)
    values (
      'b1111111-1111-4111-8111-111111111111',
      'c1111111-1111-4111-8111-111111111111',
      'Should fail while suspended'
    );
  $$,
  '42501',
  null,
  'suspended user cannot insert comments'
);

select extensions.test_mod_reset_auth();

update public.user_moderation_status
set status = 'active', suspended_until = null, internal_note = 'cleared'
where user_id = 'b1111111-1111-4111-8111-111111111111';

select extensions.lives_ok(
  $$
    select extensions.test_mod_as_user('b1111111-1111-4111-8111-111111111111', 'aal1');
    insert into public.comments (id, user_id, manga_id, body)
    values (
      'd1111111-1111-4111-8111-111111111111',
      'b1111111-1111-4111-8111-111111111111',
      'c1111111-1111-4111-8111-111111111111',
      'Hello community'
    );
  $$,
  'active user can insert visible comment'
);

select extensions.test_mod_reset_auth();

select extensions.throws_ok(
  $$
    select extensions.test_mod_as_user('b1111111-1111-4111-8111-111111111111', 'aal1');
    insert into public.comment_reports (comment_id, reporter_user_id, reason)
    values (
      'd1111111-1111-4111-8111-111111111111',
      'b1111111-1111-4111-8111-111111111111',
      'spam'
    );
  $$,
  '42501',
  null,
  'users cannot report their own comment'
);

select extensions.test_mod_reset_auth();

select extensions.lives_ok(
  $$
    select extensions.test_mod_as_user('b2222222-2222-4222-8222-222222222222', 'aal1');
    insert into public.comment_reports (id, comment_id, reporter_user_id, reason, details)
    values (
      'e1111111-1111-4111-8111-111111111111',
      'd1111111-1111-4111-8111-111111111111',
      'b2222222-2222-4222-8222-222222222222',
      'spam',
      'looks like spam'
    );
  $$,
  'other user can report a visible comment'
);

select extensions.test_mod_reset_auth();

select extensions.throws_ok(
  $$
    select extensions.test_mod_as_user('b1111111-1111-4111-8111-111111111111', 'aal2');
    select public.admin_moderate_comment(
      'd1111111-1111-4111-8111-111111111111',
      'hide',
      'spam',
      'should fail',
      null
    );
  $$,
  '42501',
  null,
  'non-admin cannot call admin_moderate_comment even at aal2'
);

select extensions.test_mod_reset_auth();

select extensions.throws_ok(
  $$
    select extensions.test_mod_as_user('b3333333-3333-4333-8333-333333333333', 'aal1');
    select public.admin_moderate_comment(
      'd1111111-1111-4111-8111-111111111111',
      'hide',
      'spam',
      'aal1 note',
      null
    );
  $$,
  '42501',
  null,
  'admin aal1 cannot moderate comments'
);

select extensions.test_mod_reset_auth();

select extensions.lives_ok(
  $$
    select extensions.test_mod_as_user('b3333333-3333-4333-8333-333333333333', 'aal2');
    select public.admin_moderate_comment(
      'd1111111-1111-4111-8111-111111111111',
      'hide',
      'spam',
      'hiding for spam',
      'req-hide-1'
    );
  $$,
  'admin aal2 can hide comment'
);

select extensions.test_mod_reset_auth();

select extensions.is(
  (select status from public.comments where id = 'd1111111-1111-4111-8111-111111111111'),
  'hidden',
  'comment status is hidden after moderation'
);

select extensions.ok(
  exists (
    select 1 from public.moderation_actions
    where target_comment_id = 'd1111111-1111-4111-8111-111111111111'
      and action_type = 'comment_hide'
      and actor_user_id = 'b3333333-3333-4333-8333-333333333333'
  ),
  'hide creates append-only audit row'
);

select extensions.is(
  (
    select comment_count
    from public.manga_statistics
    where manga_id = 'c1111111-1111-4111-8111-111111111111'
  ),
  0,
  'hidden comments do not count in manga_statistics.comment_count'
);

select extensions.is(
  extensions.test_mod_count_comments_as(
    '00000000-0000-0000-0000-000000000000',
    'd1111111-1111-4111-8111-111111111111',
    'anon'
  ),
  0,
  'anon cannot select hidden comment'
);

select extensions.lives_ok(
  $$
    select extensions.test_mod_as_user('b3333333-3333-4333-8333-333333333333', 'aal2');
    select public.admin_moderate_comment(
      'd1111111-1111-4111-8111-111111111111',
      'restore',
      'no_violation',
      'restoring comment',
      'req-restore-1'
    );
  $$,
  'admin aal2 can restore comment'
);

select extensions.test_mod_reset_auth();

select extensions.is(
  (
    select comment_count
    from public.manga_statistics
    where manga_id = 'c1111111-1111-4111-8111-111111111111'
  ),
  1,
  'restored visible comments count in manga_statistics'
);

select extensions.lives_ok(
  $$
    select extensions.test_mod_as_user('b1111111-1111-4111-8111-111111111111', 'aal1');
    update public.comments
    set status = 'deleted_by_user'
    where id = 'd1111111-1111-4111-8111-111111111111';
  $$,
  'owner can soft-delete own visible comment'
);

select extensions.test_mod_reset_auth();

select extensions.is(
  (
    select comment_count
    from public.manga_statistics
    where manga_id = 'c1111111-1111-4111-8111-111111111111'
  ),
  0,
  'user-deleted comments excluded from comment_count'
);

select extensions.throws_ok(
  $$
    select extensions.test_mod_as_user('b3333333-3333-4333-8333-333333333333', 'aal2');
    select public.admin_set_user_moderation(
      'b4444444-4444-4444-8444-444444444444',
      'ban',
      'abuse',
      'should fail against admin',
      null,
      null
    );
  $$,
  '42501',
  null,
  'cannot ban another administrator'
);

select extensions.test_mod_reset_auth();

select extensions.throws_ok(
  $$
    select extensions.test_mod_as_user('b3333333-3333-4333-8333-333333333333', 'aal2');
    select public.admin_set_user_moderation(
      'b3333333-3333-4333-8333-333333333333',
      'suspend',
      'abuse',
      'should fail self',
      now() + interval '1 day',
      null
    );
  $$,
  '42501',
  null,
  'admin cannot suspend self'
);

select extensions.test_mod_reset_auth();

select extensions.lives_ok(
  $$
    select extensions.test_mod_as_user('b3333333-3333-4333-8333-333333333333', 'aal2');
    select public.admin_set_user_moderation(
      'b2222222-2222-4222-8222-222222222222',
      'suspend',
      'harassment',
      'temporary suspension',
      now() + interval '3 days',
      'req-suspend-1'
    );
  $$,
  'admin can suspend ordinary user'
);

select extensions.test_mod_reset_auth();

select extensions.is(
  private.is_user_suspended('b2222222-2222-4222-8222-222222222222'),
  true,
  'suspended user helper returns true'
);

select extensions.lives_ok(
  $$
    select extensions.test_mod_as_user('b3333333-3333-4333-8333-333333333333', 'aal2');
    select public.admin_set_user_moderation(
      'b2222222-2222-4222-8222-222222222222',
      'ban',
      'hate_or_abuse',
      'permanent ban note',
      null,
      'req-ban-1'
    );
  $$,
  'admin can ban ordinary user'
);

select extensions.test_mod_reset_auth();

select extensions.is(
  private.is_user_banned('b2222222-2222-4222-8222-222222222222'),
  true,
  'banned user helper returns true'
);

select extensions.is(
  private.is_user_community_active('b2222222-2222-4222-8222-222222222222'),
  false,
  'banned user is not community-active'
);

select extensions.is(
  private.is_user_active('b2222222-2222-4222-8222-222222222222'),
  false,
  'banned user is not active'
);

select extensions.is(
  extensions.test_mod_count_actions_as('b1111111-1111-4111-8111-111111111111'),
  0,
  'ordinary user cannot select moderation_actions'
);

select extensions.is(
  has_table_privilege('authenticated', 'public.moderation_actions', 'update'),
  false,
  'authenticated cannot update moderation_actions'
);

select extensions.is(
  has_table_privilege('authenticated', 'public.moderation_actions', 'delete'),
  false,
  'authenticated cannot delete moderation_actions'
);

select extensions.lives_ok(
  $$
    select extensions.test_mod_as_user('b3333333-3333-4333-8333-333333333333', 'aal2');
    select public.admin_resolve_comment_report(
      'e1111111-1111-4111-8111-111111111111',
      'dismiss',
      'no_violation',
      'not spam after review',
      null,
      'req-dismiss-1'
    );
  $$,
  'admin can dismiss report'
);

select extensions.test_mod_reset_auth();

select extensions.is(
  (select status from public.comment_reports where id = 'e1111111-1111-4111-8111-111111111111'),
  'dismissed',
  'report status becomes dismissed'
);

select extensions.has_table('public', 'legal_consent_records', 'privacy consent table remains');
select extensions.has_table('public', 'account_deletion_requests', 'privacy deletion table remains');

select extensions.test_mod_reset_auth();

select extensions.finish();
rollback;
