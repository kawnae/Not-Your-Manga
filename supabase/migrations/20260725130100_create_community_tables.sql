-- Task 7 — Community / user activity tables
-- Ratings, bookmarks, reading progress, comments, comment reports.

-- ---------------------------------------------------------------------------
-- ratings
-- ---------------------------------------------------------------------------

create table if not exists public.ratings (
  user_id uuid not null references public.profiles (id) on delete cascade,
  manga_id uuid not null references public.manga (id) on delete cascade,
  rating smallint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, manga_id),
  constraint ratings_range check (rating between 1 and 5)
);

comment on table public.ratings is
  'Private per-user ratings. Public averages live only in manga_statistics.';

create index if not exists ratings_manga_id_idx on public.ratings (manga_id);

drop trigger if exists ratings_set_updated_at on public.ratings;
create trigger ratings_set_updated_at
  before update on public.ratings
  for each row
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- bookmarks
-- ---------------------------------------------------------------------------

create table if not exists public.bookmarks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  manga_id uuid not null references public.manga (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, manga_id)
);

comment on table public.bookmarks is
  'Private user library bookmarks. Counts are aggregated into manga_statistics.';

create index if not exists bookmarks_user_created_idx
  on public.bookmarks (user_id, created_at desc);
create index if not exists bookmarks_manga_id_idx on public.bookmarks (manga_id);

-- ---------------------------------------------------------------------------
-- reading_progress
-- ---------------------------------------------------------------------------

create table if not exists public.reading_progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  chapter_id uuid not null references public.chapters (id) on delete cascade,
  last_page_number integer not null,
  completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, chapter_id),
  constraint reading_progress_page_positive check (last_page_number > 0)
);

comment on table public.reading_progress is
  'Private reading position. last_page_number vs live page count is validated by a future server operation (pages can be reordered). Admins do not inherit access to other users’ progress.';

create index if not exists reading_progress_user_updated_idx
  on public.reading_progress (user_id, updated_at desc);
create index if not exists reading_progress_chapter_id_idx
  on public.reading_progress (chapter_id);

create or replace function public.manage_reading_progress_completed_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.completed and (tg_op = 'INSERT' or not old.completed) then
    new.completed_at = coalesce(new.completed_at, now());
  elsif not new.completed then
    new.completed_at = null;
  end if;
  return new;
end;
$$;

revoke all on function public.manage_reading_progress_completed_at() from public;
revoke all on function public.manage_reading_progress_completed_at() from anon;
revoke all on function public.manage_reading_progress_completed_at() from authenticated;

drop trigger if exists reading_progress_completed_at on public.reading_progress;
create trigger reading_progress_completed_at
  before insert or update on public.reading_progress
  for each row
  execute function public.manage_reading_progress_completed_at();

drop trigger if exists reading_progress_set_updated_at on public.reading_progress;
create trigger reading_progress_set_updated_at
  before update on public.reading_progress
  for each row
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- comments
-- ---------------------------------------------------------------------------

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  manga_id uuid references public.manga (id) on delete cascade,
  chapter_id uuid references public.chapters (id) on delete cascade,
  body text not null,
  is_spoiler boolean not null default false,
  status text not null default 'visible',
  moderation_reason text,
  moderated_by uuid references public.profiles (id) on delete set null,
  moderated_at timestamptz,
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint comments_exactly_one_target check (
    (manga_id is not null and chapter_id is null)
    or (manga_id is null and chapter_id is not null)
  ),
  constraint comments_body_length check (
    char_length(btrim(body)) between 1 and 4000
  ),
  constraint comments_status_supported check (
    status in ('visible', 'hidden', 'removed')
  ),
  constraint comments_moderation_reason_length check (
    moderation_reason is null or char_length(moderation_reason) <= 500
  )
);

comment on table public.comments is
  'Manga or chapter comments. Ordinary users cannot hard-delete; moderation uses status. Visible counts roll into manga_statistics.';

create index if not exists comments_manga_id_idx
  on public.comments (manga_id)
  where manga_id is not null;
create index if not exists comments_chapter_id_idx
  on public.comments (chapter_id)
  where chapter_id is not null;
create index if not exists comments_status_idx on public.comments (status);
create index if not exists comments_user_id_idx on public.comments (user_id);
create index if not exists comments_created_at_idx
  on public.comments (created_at desc);

create or replace function public.manage_comment_edited_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
    and (
      new.body is distinct from old.body
      or new.is_spoiler is distinct from old.is_spoiler
    )
  then
    new.edited_at = now();
  end if;
  return new;
end;
$$;

revoke all on function public.manage_comment_edited_at() from public;
revoke all on function public.manage_comment_edited_at() from anon;
revoke all on function public.manage_comment_edited_at() from authenticated;

drop trigger if exists comments_edited_at on public.comments;
create trigger comments_edited_at
  before update on public.comments
  for each row
  execute function public.manage_comment_edited_at();

-- Prevent non-admins from changing ownership, target, or moderation fields.
-- Column grants alone are insufficient for status spoofing after hide/remove.
create or replace function public.protect_comment_moderation_fields()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if public.is_admin() then
    return new;
  end if;

  if new.user_id is distinct from old.user_id
    or new.manga_id is distinct from old.manga_id
    or new.chapter_id is distinct from old.chapter_id
    or new.status is distinct from old.status
    or new.moderation_reason is distinct from old.moderation_reason
    or new.moderated_by is distinct from old.moderated_by
    or new.moderated_at is distinct from old.moderated_at
  then
    raise exception 'COMMENT_MODERATION_LOCKED'
      using errcode = '42501';
  end if;

  if old.status is distinct from 'visible' then
    raise exception 'COMMENT_NOT_EDITABLE'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

comment on function public.protect_comment_moderation_fields() is
  'Ordinary users may only edit body/is_spoiler on their own visible comments. Admins may update moderation fields. Chosen over column grants alone so status cannot be reset to visible after moderation.';

revoke all on function public.protect_comment_moderation_fields() from public;
revoke all on function public.protect_comment_moderation_fields() from anon;
revoke all on function public.protect_comment_moderation_fields() from authenticated;

drop trigger if exists comments_protect_moderation on public.comments;
create trigger comments_protect_moderation
  before update on public.comments
  for each row
  execute function public.protect_comment_moderation_fields();

drop trigger if exists comments_set_updated_at on public.comments;
create trigger comments_set_updated_at
  before update on public.comments
  for each row
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- comment_reports
-- ---------------------------------------------------------------------------

create table if not exists public.comment_reports (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.comments (id) on delete cascade,
  reporter_user_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null,
  details text,
  status text not null default 'open',
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  resolution_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint comment_reports_reason_supported check (
    reason in (
      'spam',
      'harassment',
      'hate_speech',
      'sexual_content',
      'violence',
      'spoiler',
      'illegal_content',
      'other'
    )
  ),
  constraint comment_reports_status_supported check (
    status in ('open', 'reviewed', 'dismissed', 'actioned')
  ),
  constraint comment_reports_details_length check (
    details is null or char_length(details) <= 2000
  ),
  constraint comment_reports_resolution_note_length check (
    resolution_note is null or char_length(resolution_note) <= 2000
  ),
  constraint comment_reports_one_per_user unique (comment_id, reporter_user_id)
);

comment on table public.comment_reports is
  'User-submitted comment reports. Reporters may not modify after insert; admins review.';

create index if not exists comment_reports_status_idx
  on public.comment_reports (status);
create index if not exists comment_reports_comment_id_idx
  on public.comment_reports (comment_id);
create index if not exists comment_reports_reporter_idx
  on public.comment_reports (reporter_user_id);
create index if not exists comment_reports_created_at_idx
  on public.comment_reports (created_at desc);

drop trigger if exists comment_reports_set_updated_at on public.comment_reports;
create trigger comment_reports_set_updated_at
  before update on public.comment_reports
  for each row
  execute function public.set_updated_at();
