-- Preserve a user's completed-chapter count even when progress, chapters, or
-- manga are later removed. chapter_id is intentionally not a foreign key.

create table if not exists public.read_chapter_history (
  user_id uuid not null references public.profiles (id) on delete cascade,
  chapter_id uuid not null,
  first_read_at timestamptz not null default now(),
  primary key (user_id, chapter_id)
);

comment on table public.read_chapter_history is
  'Immutable per-user ledger of chapters completed at least once. Chapter IDs remain after catalogue deletion so lifetime counts never decrease.';

insert into public.read_chapter_history (user_id, chapter_id, first_read_at)
select user_id, chapter_id, coalesce(completed_at, updated_at, created_at)
from public.reading_progress
where completed
on conflict (user_id, chapter_id) do nothing;

create or replace function public.record_completed_chapter()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.completed then
    insert into public.read_chapter_history (user_id, chapter_id, first_read_at)
    values (
      new.user_id,
      new.chapter_id,
      coalesce(new.completed_at, new.updated_at, now())
    )
    on conflict (user_id, chapter_id) do nothing;
  end if;

  return new;
end;
$$;

revoke all on function public.record_completed_chapter() from public;
revoke all on function public.record_completed_chapter() from anon;
revoke all on function public.record_completed_chapter() from authenticated;

drop trigger if exists reading_progress_record_completed_chapter
  on public.reading_progress;
create trigger reading_progress_record_completed_chapter
  after insert or update of completed on public.reading_progress
  for each row
  when (new.completed)
  execute function public.record_completed_chapter();

alter table public.read_chapter_history enable row level security;
alter table public.read_chapter_history force row level security;
revoke all on table public.read_chapter_history from public, anon, authenticated;
grant select on table public.read_chapter_history to authenticated;

drop policy if exists "read_chapter_history_select_own"
  on public.read_chapter_history;
create policy "read_chapter_history_select_own"
  on public.read_chapter_history for select to authenticated
  using (user_id = (select auth.uid()));
