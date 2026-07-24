# Supabase

SQL migrations for Not Your Manga.

Apply against your Supabase project (SQL editor or CLI):

```bash
# Example with Supabase CLI linked to your project
supabase db push
```

Or paste `migrations/*.sql` into the Supabase SQL editor.

After applying `20260723120000_create_profiles.sql`, email/password signup seeds `public.profiles` from Auth metadata (`username`, `display_name`).
