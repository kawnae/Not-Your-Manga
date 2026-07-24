-- Trusted administrator roles (Authentication Task 5)
-- Apply with the Supabase CLI or SQL editor against your project.

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------

create table if not exists public.user_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, role),
  constraint user_roles_role_supported check (role in ('admin'))
);

comment on table public.user_roles is
  'Trusted application roles. Source of truth for administrator authorization. Never store roles in profiles or user_metadata.';

create index if not exists user_roles_role_idx
  on public.user_roles (role);

-- ---------------------------------------------------------------------------
-- Helper for future RLS policies (current auth.uid() only)
-- ---------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role = 'admin'
  );
$$;

comment on function public.is_admin() is
  'Returns true only when auth.uid() has an admin role row. Cannot inspect other users.';

revoke all on function public.is_admin() from public;
revoke all on function public.is_admin() from anon;
grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.user_roles enable row level security;
alter table public.user_roles force row level security;

revoke all on table public.user_roles from public;
revoke all on table public.user_roles from anon;
revoke all on table public.user_roles from authenticated;

grant select on table public.user_roles to authenticated;

drop policy if exists "user_roles_select_own" on public.user_roles;
create policy "user_roles_select_own"
  on public.user_roles
  for select
  to authenticated
  using (user_id = (select auth.uid()));

-- No insert/update/delete policies for authenticated or anon.
-- Role assignment is performed only via reviewed SQL / service role.
