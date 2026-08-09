-- Stage 1/3: expand and backfill while the legacy reader remains available.
-- This migration deliberately keeps every legacy table, column, policy, RPC,
-- and trigger needed by the currently deployed application.

alter table public.manga
  add column source text not null default 'legacy',
  add column external_id text,
  add column source_url text,
  add column cover_url text,
  add column authors text[] not null default '{}'::text[],
  add column artists text[] not null default '{}'::text[],
  add column genre_names text[] not null default '{}'::text[],
  add column total_chapters numeric(8, 2),
  add column total_volumes numeric(8, 2),
  add column metadata_synced_at timestamptz;

update public.manga m
set
  source = 'legacy',
  authors = case when btrim(m.author) = '' then '{}'::text[] else array[m.author] end,
  artists = case when m.artist is null or btrim(m.artist) = '' then '{}'::text[] else array[m.artist] end,
  genre_names = coalesce((
    select array_agg(g.name order by g.name)
    from public.manga_genres mg
    join public.genres g on g.id = mg.genre_id
    where mg.manga_id = m.id
  ), '{}'::text[]);

alter table public.manga
  add constraint manga_source_format check (
    source ~ '^[a-z0-9]+([_-][a-z0-9]+)*$'
    and char_length(source) between 1 and 64
  ),
  add constraint manga_external_identity_coherent check (
    (source = 'legacy' and external_id is null)
    or (source <> 'legacy' and external_id is not null and btrim(external_id) <> '')
  ),
  add constraint manga_source_url_absolute check (source_url is null or source_url ~ '^https://'),
  add constraint manga_cover_url_absolute check (cover_url is null or cover_url ~ '^https://'),
  add constraint manga_total_chapters_non_negative check (total_chapters is null or total_chapters >= 0),
  add constraint manga_total_volumes_non_negative check (total_volumes is null or total_volumes >= 0);

create unique index manga_source_external_id_unique
  on public.manga (source, external_id) where external_id is not null;
create index manga_source_idx on public.manga (source);
create index manga_external_id_idx on public.manga (external_id) where external_id is not null;

comment on table public.manga is
  'Lightweight normalized references for locally relevant provider titles. Legacy rows retain their UUID and slug until explicitly reconciled.';
comment on column public.manga.external_id is
  'Stable provider identity. Null only for unreconciled source=legacy rows.';

create table public.library_entries (
  user_id uuid not null references public.profiles (id) on delete cascade,
  manga_id uuid not null references public.manga (id) on delete cascade,
  status text not null default 'plan_to_read',
  progress_chapters numeric(8, 2) not null default 0,
  progress_volumes numeric(8, 2) not null default 0,
  progress_chapters_high_water numeric(8, 2) not null default 0,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, manga_id),
  constraint library_entries_status_supported check (
    status in ('reading', 'completed', 'on_hold', 'plan_to_read', 'dropped')
  ),
  constraint library_entries_progress_non_negative check (
    progress_chapters >= 0 and progress_volumes >= 0 and progress_chapters_high_water >= 0
  ),
  constraint library_entries_high_water_valid check (progress_chapters_high_water >= progress_chapters),
  constraint library_entries_completed_at_coherent check (status = 'completed' or completed_at is null)
);

create index library_entries_user_updated_idx on public.library_entries (user_id, updated_at desc);
create index library_entries_manga_idx on public.library_entries (manga_id);
create index library_entries_user_status_idx on public.library_entries (user_id, status);
create trigger library_entries_set_updated_at
  before update on public.library_entries
  for each row execute function public.set_updated_at();

create table public.tracking_statistics (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  chapters_read_lifetime numeric(12, 2) not null default 0,
  updated_at timestamptz not null default now(),
  constraint tracking_statistics_chapters_non_negative check (chapters_read_lifetime >= 0)
);

comment on table public.library_entries is
  'Private manga-level tracker state. Ownership comes from the authenticated session.';
comment on column public.library_entries.progress_chapters_high_water is
  'Internal lifetime-count high-water mark. Decreasing progress never decreases or re-counts lifetime chapters.';
comment on table public.tracking_statistics is
  'Private permanent user tracking aggregates. Lifetime chapters never decrease when progress or titles are removed.';

insert into public.library_entries (
  user_id, manga_id, status, progress_chapters, progress_chapters_high_water,
  started_at, created_at, updated_at
)
select
  b.user_id,
  b.manga_id,
  case when p.progress_chapters is null then 'plan_to_read' else 'reading' end,
  coalesce(p.progress_chapters, 0),
  coalesce(p.progress_chapters, 0),
  p.started_at,
  least(b.created_at, coalesce(p.started_at, b.created_at)),
  greatest(b.created_at, coalesce(p.updated_at, b.created_at))
from public.bookmarks b
left join lateral (
  select max(c.chapter_number) progress_chapters, min(rp.created_at) started_at, max(rp.updated_at) updated_at
  from public.reading_progress rp
  join public.chapters c on c.id = rp.chapter_id
  where rp.user_id = b.user_id and c.manga_id = b.manga_id
) p on true
on conflict (user_id, manga_id) do nothing;

insert into public.library_entries (
  user_id, manga_id, status, progress_chapters, progress_chapters_high_water,
  started_at, created_at, updated_at
)
select
  rp.user_id, c.manga_id, 'reading', max(c.chapter_number), max(c.chapter_number),
  min(rp.created_at), min(rp.created_at), max(rp.updated_at)
from public.reading_progress rp
join public.chapters c on c.id = rp.chapter_id
group by rp.user_id, c.manga_id
on conflict (user_id, manga_id) do update set
  status = case when public.library_entries.status = 'plan_to_read' then 'reading' else public.library_entries.status end,
  progress_chapters = greatest(public.library_entries.progress_chapters, excluded.progress_chapters),
  progress_chapters_high_water = greatest(public.library_entries.progress_chapters_high_water, excluded.progress_chapters_high_water),
  started_at = coalesce(public.library_entries.started_at, excluded.started_at),
  updated_at = greatest(public.library_entries.updated_at, excluded.updated_at);

insert into public.tracking_statistics (user_id, chapters_read_lifetime)
select p.id, coalesce(h.chapter_count, 0)
from public.profiles p
left join (
  select user_id, count(*)::numeric chapter_count
  from public.read_chapter_history group by user_id
) h on h.user_id = p.id
on conflict (user_id) do update set
  chapters_read_lifetime = greatest(public.tracking_statistics.chapters_read_lifetime, excluded.chapters_read_lifetime);

alter table public.comments
  add column legacy_chapter_number numeric(8, 2),
  add column legacy_chapter_title text,
  add constraint comments_legacy_chapter_title_length check (
    legacy_chapter_title is null or char_length(legacy_chapter_title) <= 200
  );

update public.comments cm
set legacy_chapter_number = ch.chapter_number, legacy_chapter_title = ch.title
from public.chapters ch
where cm.chapter_id = ch.id;

comment on column public.comments.legacy_chapter_number is
  'Read-only context retained when a hosted chapter comment is moved to its parent manga.';

alter table public.manga_statistics
  add column tracked_count bigint not null default 0,
  add constraint manga_statistics_tracked_count_non_negative check (tracked_count >= 0);

create or replace function public.refresh_manga_tracked_stats(p_manga_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_manga_id is null then return; end if;
  update public.manga_statistics
  set tracked_count = (select count(*) from public.library_entries le where le.manga_id = p_manga_id),
      updated_at = now()
  where manga_id = p_manga_id;
end;
$$;

create or replace function public.trg_library_entries_refresh_stats()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.refresh_manga_tracked_stats(coalesce(new.manga_id, old.manga_id));
  if tg_op = 'UPDATE' and old.manga_id is distinct from new.manga_id then
    perform public.refresh_manga_tracked_stats(old.manga_id);
  end if;
  return coalesce(new, old);
end;
$$;

create trigger library_entries_refresh_stats
  after insert or update or delete on public.library_entries
  for each row execute function public.trg_library_entries_refresh_stats();

update public.manga_statistics s
set tracked_count = (select count(*) from public.library_entries le where le.manga_id = s.manga_id);

create or replace function public.manage_library_entry_progress()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_previous_high_water numeric(8, 2) := 0;
  v_increase numeric(8, 2);
begin
  if tg_op = 'UPDATE' then v_previous_high_water := old.progress_chapters_high_water; end if;
  new.progress_chapters_high_water := greatest(
    v_previous_high_water, new.progress_chapters, new.progress_chapters_high_water
  );
  v_increase := greatest(new.progress_chapters_high_water - v_previous_high_water, 0);
  if v_increase > 0 then
    insert into public.tracking_statistics (user_id, chapters_read_lifetime)
    values (new.user_id, v_increase)
    on conflict (user_id) do update set
      chapters_read_lifetime = public.tracking_statistics.chapters_read_lifetime + excluded.chapters_read_lifetime,
      updated_at = now();
  end if;
  if new.status = 'completed' then new.completed_at := coalesce(new.completed_at, now());
  else new.completed_at := null; end if;
  if new.status <> 'plan_to_read' then new.started_at := coalesce(new.started_at, now()); end if;
  return new;
end;
$$;

create trigger library_entries_manage_progress
  before insert or update on public.library_entries
  for each row execute function public.manage_library_entry_progress();

alter table public.library_entries enable row level security;
alter table public.library_entries force row level security;
alter table public.tracking_statistics enable row level security;
alter table public.tracking_statistics force row level security;
revoke all on public.library_entries from public, anon, authenticated;
revoke all on public.tracking_statistics from public, anon, authenticated;
grant select, insert, update, delete on public.library_entries to authenticated;
grant select on public.tracking_statistics to authenticated;

create policy "library_entries_select_own" on public.library_entries
  for select to authenticated using (user_id = (select auth.uid()));
create policy "library_entries_insert_own_active" on public.library_entries
  for insert to authenticated with check (
    user_id = (select auth.uid()) and (select private.is_user_community_active())
  );
create policy "library_entries_update_own_active" on public.library_entries
  for update to authenticated
  using (user_id = (select auth.uid()) and (select private.is_user_community_active()))
  with check (user_id = (select auth.uid()) and (select private.is_user_community_active()));
create policy "library_entries_delete_own_active" on public.library_entries
  for delete to authenticated using (
    user_id = (select auth.uid()) and (select private.is_user_community_active())
  );
create policy "tracking_statistics_select_own" on public.tracking_statistics
  for select to authenticated using (user_id = (select auth.uid()));
