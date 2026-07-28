-- Hotfix: store a normalized within-page reading offset for resume.
-- Preserves existing PK, RLS, ownership policies, completion triggers, and indexes.

alter table public.reading_progress
  add column if not exists page_offset_ratio double precision not null default 0;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'reading_progress_page_offset_ratio_range'
      and conrelid = 'public.reading_progress'::regclass
  ) then
    alter table public.reading_progress
      add constraint reading_progress_page_offset_ratio_range
      check (page_offset_ratio >= 0::double precision and page_offset_ratio <= 1::double precision);
  end if;
end;
$$;

comment on column public.reading_progress.page_offset_ratio is
  'Normalized vertical position within last_page_number (0 = top of page, 1 = bottom). Used with last_page_number to restore reader position inside tall images.';
