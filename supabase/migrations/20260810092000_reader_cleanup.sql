-- Stage 3/3: post-cutover database cleanup.
-- Apply only after tracker smoke tests and the acceptance window have passed.
-- R2 object cleanup is deliberately separate and is never performed by SQL.

drop table public.reading_progress;
drop table public.read_chapter_history;
drop table public.bookmarks;
drop table public.chapter_pages;
drop table public.manga_covers;
drop table public.chapters;
drop table public.manga_genres;
drop table public.genres;
