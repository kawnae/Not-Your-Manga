# Supabase

SQL migrations for Not Your Manga.

Apply against your Supabase project (SQL editor or CLI):

```bash
# Example with Supabase CLI linked to your project
supabase db push
```

Or paste `migrations/*.sql` into the Supabase SQL editor.

## Profiles

After applying `20260723120000_create_profiles.sql`, email/password signup seeds `public.profiles` from Auth metadata (`username`, `display_name`).

## Administrator bootstrap (`user_roles`)

After applying `20260725120000_create_user_roles.sql`, administrators are assigned **manually** by Auth user UUID. Do not use email, username, OAuth provider, or `user_metadata`.

There is no public admin-registration route. The first administrator is created through a reviewed migration or the Supabase SQL Editor.

1. Open **Authentication → Users** in the Supabase dashboard and copy the user’s UUID.
2. Insert the trusted role (placeholder UUID only — never commit a real UUID):

```sql
insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000000000'::uuid, 'admin')
on conflict (user_id, role) do nothing;
```

3. To remove admin access:

```sql
delete from public.user_roles
where user_id = '00000000-0000-0000-0000-000000000000'::uuid
  and role = 'admin';
```

Ordinary users have no `user_roles` row and are not administrators. Adding `role: "admin"` to Auth `user_metadata` does not grant access.
