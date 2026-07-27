-- Related report resolution when moderating comments (Task 15 follow-up)

begin;

select extensions.plan(24);

create or replace function extensions.test_related_as_user(
  p_user_id uuid,
  p_aal text default 'aal2'
)
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claim.aal', p_aal, true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user_id::text, 'role', 'authenticated', 'aal', p_aal)::text,
    true
  );
end;
$$;

create or replace function extensions.test_related_reset_auth()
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
      'authenticated', 'authenticated', 'rel-author@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"relauthor","display_name":"Rel Author"}'::jsonb,
      now(), now()
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      'a2222222-2222-4222-8222-222222222222',
      'authenticated', 'authenticated', 'rel-reporter1@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"relrep1","display_name":"Rel Rep 1"}'::jsonb,
      now(), now()
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      'a3333333-3333-4333-8333-333333333333',
      'authenticated', 'authenticated', 'rel-reporter2@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"relrep2","display_name":"Rel Rep 2"}'::jsonb,
      now(), now()
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      'a4444444-4444-4444-8444-444444444444',
      'authenticated', 'authenticated', 'rel-admin@example.com',
      crypt('password-password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"reladmin","display_name":"Rel Admin"}'::jsonb,
      now(), now()
    );

    insert into public.profiles (id, username, display_name)
    values
      ('a1111111-1111-4111-8111-111111111111', 'relauthor', 'Rel Author'),
      ('a2222222-2222-4222-8222-222222222222', 'relrep1', 'Rel Rep 1'),
      ('a3333333-3333-4333-8333-333333333333', 'relrep2', 'Rel Rep 2'),
      ('a4444444-4444-4444-8444-444444444444', 'reladmin', 'Rel Admin')
    on conflict (id) do update
      set username = excluded.username,
          display_name = excluded.display_name;

    insert into public.user_roles (user_id, role)
    values ('a4444444-4444-4444-8444-444444444444', 'admin')
    on conflict do nothing;

    insert into public.manga (
      id, slug, title, synopsis, author, artist, manga_type,
      series_status, publication_status, published_at, created_by
    ) values (
      'a5555555-5555-4555-8555-555555555555',
      'related-report-manga',
      'Related Report Manga',
      'Synopsis',
      'Author',
      'Artist',
      'manga',
      'ongoing',
      'published',
      now(),
      'a4444444-4444-4444-8444-444444444444'
    );

    insert into public.comments (id, user_id, manga_id, body)
    values (
      'a6666666-6666-4666-8666-666666666666',
      'a1111111-1111-4111-8111-111111111111',
      'a5555555-5555-4555-8555-555555555555',
      'Report this comment'
    );

    insert into public.comment_reports (
      id, comment_id, reporter_user_id, reason, details, status
    ) values
    (
      'a7777777-7777-4777-8777-777777777777',
      'a6666666-6666-4666-8666-666666666666',
      'a2222222-2222-4222-8222-222222222222',
      'spam',
      'spam details one',
      'open'
    ),
    (
      'a8888888-8888-4888-8888-888888888888',
      'a6666666-6666-4666-8666-666666666666',
      'a3333333-3333-4333-8333-333333333333',
      'harassment',
      'harassment details two',
      'reviewing'
    );
  $$,
  'seed related-report fixtures'
);

select extensions.test_related_as_user('a4444444-4444-4444-8444-444444444444', 'aal2');

select extensions.is(
  (
    select (public.admin_moderate_comment(
      'a6666666-6666-4666-8666-666666666666',
      'hide',
      'spam',
      'hide for related test',
      'req-related-hide'
    )->>'related_reports_actioned')::int
  ),
  2,
  'hiding a comment actions all open/reviewing reports'
);

select extensions.is(
  (select status from public.comments where id = 'a6666666-6666-4666-8666-666666666666'),
  'hidden',
  'comment status becomes hidden'
);

select extensions.is(
  (
    select count(*)::int
    from public.comment_reports
    where comment_id = 'a6666666-6666-4666-8666-666666666666'
      and status = 'actioned'
      and resolution_code = 'comment_hidden'
  ),
  2,
  'both reporters reports are actioned with comment_hidden'
);

select extensions.is(
  (
    select details from public.comment_reports
    where id = 'a7777777-7777-4777-8777-777777777777'
  ),
  'spam details one',
  'original report details preserved on hide'
);

select extensions.is(
  (
    select reason from public.comment_reports
    where id = 'a8888888-8888-4888-8888-888888888888'
  ),
  'harassment',
  'original report reason preserved on hide'
);

select extensions.is(
  (
    select count(*)::int
    from public.moderation_actions
    where target_comment_id = 'a6666666-6666-4666-8666-666666666666'
      and action_type = 'comment_hide'
  ),
  1,
  'one comment_hide audit action is created'
);

select extensions.is(
  (
    select (resulting_state->>'related_reports_actioned')::int
    from public.moderation_actions
    where target_comment_id = 'a6666666-6666-4666-8666-666666666666'
      and action_type = 'comment_hide'
    order by created_at desc
    limit 1
  ),
  2,
  'audit records related report count'
);

select extensions.test_related_reset_auth();

-- Restore comment and reopen reports for sibling-behaviour tests (admin RPC + postgres).
select extensions.lives_ok(
  $$
    select extensions.test_related_as_user('a4444444-4444-4444-8444-444444444444', 'aal2');
    select public.admin_moderate_comment(
      'a6666666-6666-4666-8666-666666666666',
      'restore',
      'no_violation',
      'reset for sibling tests',
      'req-related-reset'
    );
    select extensions.test_related_reset_auth();
    update public.comment_reports
    set status = 'open', reviewed_by = null, reviewed_at = null,
        resolution_code = null, resolution_note = null
    where id = 'a7777777-7777-4777-8777-777777777777';
    update public.comment_reports
    set status = 'reviewing', reviewed_by = null, reviewed_at = null,
        resolution_code = null, resolution_note = null
    where id = 'a8888888-8888-4888-8888-888888888888';
  $$,
  'restore comment and reset reports for sibling behaviour tests'
);

select extensions.test_related_as_user('a4444444-4444-4444-8444-444444444444', 'aal2');

select extensions.lives_ok(
  $$
    select public.admin_resolve_comment_report(
      'a7777777-7777-4777-8777-777777777777',
      'dismiss',
      'no_violation',
      'dismiss only selected',
      null,
      'req-related-dismiss'
    );
  $$,
  'admin can dismiss one report'
);

select extensions.is(
  (select status from public.comment_reports where id = 'a7777777-7777-4777-8777-777777777777'),
  'dismissed',
  'selected report is dismissed'
);

select extensions.is(
  (select status from public.comment_reports where id = 'a8888888-8888-4888-8888-888888888888'),
  'reviewing',
  'sibling report stays reviewing after dismiss'
);

select extensions.is(
  (select status from public.comments where id = 'a6666666-6666-4666-8666-666666666666'),
  'visible',
  'dismiss does not change comment status'
);

select extensions.lives_ok(
  $$
    select public.admin_resolve_comment_report(
      'a8888888-8888-4888-8888-888888888888',
      'resolve',
      'no_violation',
      'resolve without comment action',
      null,
      'req-related-resolve-only'
    );
  $$,
  'admin can resolve one report without comment action'
);

select extensions.is(
  (select status from public.comment_reports where id = 'a8888888-8888-4888-8888-888888888888'),
  'actioned',
  'selected report is actioned without comment change'
);

select extensions.is(
  (select status from public.comments where id = 'a6666666-6666-4666-8666-666666666666'),
  'visible',
  'resolve without comment action leaves comment visible'
);

select extensions.test_related_reset_auth();

-- Remove with resolve+remove closes all remaining open reports
select extensions.lives_ok(
  $$
    update public.comment_reports
    set status = 'open', reviewed_by = null, reviewed_at = null,
        resolution_code = null, resolution_note = null
    where id = 'a7777777-7777-4777-8777-777777777777';

    update public.comment_reports
    set status = 'reviewing', reviewed_by = null, reviewed_at = null,
        resolution_code = null, resolution_note = null
    where id = 'a8888888-8888-4888-8888-888888888888';

    select extensions.test_related_as_user('a4444444-4444-4444-8444-444444444444', 'aal2');
    select public.admin_resolve_comment_report(
      'a7777777-7777-4777-8777-777777777777',
      'resolve',
      'content_removed',
      'remove via resolve',
      'remove',
      'req-related-resolve-remove'
    );
  $$,
  'resolve with remove actions sibling reports'
);

select extensions.is(
  (
    select count(*)::int
    from public.comment_reports
    where comment_id = 'a6666666-6666-4666-8666-666666666666'
      and status = 'actioned'
      and resolution_code = 'comment_removed'
  ),
  2,
  'removing via resolve actions all open/reviewing reports'
);

select extensions.is(
  (select status from public.comments where id = 'a6666666-6666-4666-8666-666666666666'),
  'removed_by_moderator',
  'comment is removed by moderator'
);

select extensions.is(
  (
    select count(*)::int
    from public.comment_reports
    where comment_id = 'a6666666-6666-4666-8666-666666666666'
  ),
  2,
  'no report rows are deleted'
);

select extensions.test_related_reset_auth();

-- Restore does not reopen old reports; new report allowed
select extensions.lives_ok(
  $$
    select extensions.test_related_as_user('a4444444-4444-4444-8444-444444444444', 'aal2');
    select public.admin_moderate_comment(
      'a6666666-6666-4666-8666-666666666666',
      'hide',
      'spam',
      'hide before restore test',
      'req-related-hide-again'
    );
    select public.admin_moderate_comment(
      'a6666666-6666-4666-8666-666666666666',
      'restore',
      'no_violation',
      'restore comment',
      'req-related-restore'
    );
  $$,
  'admin can restore hidden comment'
);

select extensions.is(
  (
    select count(*)::int
    from public.comment_reports
    where comment_id = 'a6666666-6666-4666-8666-666666666666'
      and status in ('open', 'reviewing')
  ),
  0,
  'restore does not reopen old reports'
);

select extensions.lives_ok(
  $$
    select extensions.test_related_as_user('a2222222-2222-4222-8222-222222222222', 'aal1');
    insert into public.comment_reports (comment_id, reporter_user_id, reason)
    values (
      'a6666666-6666-4666-8666-666666666666',
      'a2222222-2222-4222-8222-222222222222',
      'spam'
    );
  $$,
  'new report allowed after restore when comment is visible'
);

select extensions.throws_ok(
  $$
    select extensions.test_related_as_user('a4444444-4444-4444-8444-444444444444', 'aal1');
    select public.admin_moderate_comment(
      'a6666666-6666-4666-8666-666666666666',
      'hide',
      'spam',
      'aal1 should fail',
      null
    );
  $$,
  '42501',
  null,
  'admin aal1 cannot moderate comments'
);

select extensions.test_related_reset_auth();

select extensions.finish();
rollback;
