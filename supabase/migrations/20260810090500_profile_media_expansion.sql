-- Private profile-media pointers. Object bytes live in the existing R2 bucket;
-- raw keys are intentionally unavailable to browser roles.

create table public.profile_media (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  avatar_object_key text,
  cover_object_key text,
  updated_at timestamptz not null default now(),
  constraint profile_media_avatar_key_owned check (
    avatar_object_key is null
    or avatar_object_key like 'profiles/' || user_id::text || '/avatars/%'
  ),
  constraint profile_media_cover_key_owned check (
    cover_object_key is null
    or cover_object_key like 'profiles/' || user_id::text || '/covers/%'
  )
);

create trigger profile_media_set_updated_at
  before update on public.profile_media
  for each row execute function public.set_updated_at();

alter table public.profile_media enable row level security;
alter table public.profile_media force row level security;
revoke all on public.profile_media from public, anon, authenticated;

comment on table public.profile_media is
  'Private R2 object pointers for profile avatars and covers. Access is mediated by trusted server routes.';
