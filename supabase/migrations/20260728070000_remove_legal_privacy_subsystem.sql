-- Remove Task 14 legal/privacy subsystem and the copyright comment-report reason.
-- Forward-only. Do not auto-push this migration.

-- ---------------------------------------------------------------------------
-- Comment reports: remove copyright reason
-- ---------------------------------------------------------------------------

update public.comment_reports
set reason = 'other'
where reason = 'copyright';

alter table public.comment_reports
  drop constraint if exists comment_reports_reason_supported;

alter table public.comment_reports
  add constraint comment_reports_reason_supported check (
    reason in (
      'spam',
      'harassment',
      'hate_or_abuse',
      'sexual_content',
      'violence_or_threat',
      'personal_information',
      'other'
    )
  );

-- ---------------------------------------------------------------------------
-- Drop Task 14 RPCs
-- ---------------------------------------------------------------------------

drop function if exists public.submit_copyright_complaint(
  text, text, text, text, text, boolean, boolean, text
);

drop function if exists public.admin_begin_account_deletion_assist(uuid, text);

drop function if exists public.mark_account_deletion_completed(uuid);

drop function if exists public.begin_own_account_deletion(text);

drop function if exists public.record_own_legal_consent(text, text, text, text);

-- ---------------------------------------------------------------------------
-- Drop Task 14 tables
-- ---------------------------------------------------------------------------

drop table if exists public.copyright_complaints;
drop table if exists public.account_deletion_requests;
drop table if exists public.legal_consent_records;

-- ---------------------------------------------------------------------------
-- Restore pre-Task-14 reserved username baseline
-- ---------------------------------------------------------------------------

create or replace function public.is_reserved_username(candidate text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.lower(candidate) in (
    'admin',
    'administrator',
    'api',
    'auth',
    'callback',
    'help',
    'library',
    'login',
    'logout',
    'me',
    'mod',
    'moderator',
    'notyourmanga',
    'null',
    'onboarding',
    'owner',
    'profile',
    'root',
    'settings',
    'sign-in',
    'sign-up',
    'signin',
    'signout',
    'signup',
    'staff',
    'support',
    'system',
    'undefined',
    'user',
    'username',
    'www'
  );
$$;
