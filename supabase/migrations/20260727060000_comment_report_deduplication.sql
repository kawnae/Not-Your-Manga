-- Task 15 follow-up: one unresolved report per reporter/comment (reason-agnostic).
-- Forward-only. Do not auto-push. Do not edit pushed migrations.
--
-- One-time reconciliation:
-- If production already has multiple open/reviewing rows for the same
-- comment_id + reporter_user_id (different reasons), keep the earliest
-- report (created_at, then id) and dismiss extras as duplicate.
-- Original reason, details, and created_at are preserved on every row.
-- No administrator actor or moderation_actions rows are created.

with ranked_unresolved as (
  select
    cr.id,
    row_number() over (
      partition by cr.comment_id, cr.reporter_user_id
      order by cr.created_at asc, cr.id asc
    ) as keep_rank
  from public.comment_reports cr
  where cr.status in ('open', 'reviewing')
)
update public.comment_reports cr
set
  status = 'dismissed',
  resolution_code = 'duplicate'
from ranked_unresolved ru
where cr.id = ru.id
  and ru.keep_rank > 1;

drop index if exists public.comment_reports_open_unique;

create unique index comment_reports_unresolved_unique
  on public.comment_reports (comment_id, reporter_user_id)
  where status in ('open', 'reviewing');

comment on index public.comment_reports_unresolved_unique is
  'At most one open or reviewing report per reporter and comment, regardless of reason.';
