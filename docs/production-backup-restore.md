# Production backup and restoration

Never store backup files or secrets in git. Verify capabilities against the **current** Supabase plan before relying on automated backups.

## Supabase PostgreSQL

### Check hosted backup capability

1. Open Supabase Dashboard → Project → **Database** → **Backups**
2. Record whether daily backups, PITR, or manual exports are available on the current plan
3. Do not assume point-in-time recovery on Free tier

### Pre-release backup

From a trusted operator machine with the Supabase CLI linked to the hosted project:

```bash
npx supabase db dump --linked -f backups/pre-release-$(date +%Y%m%d).sql
```

- Store dumps outside the repository
- Encrypt at rest
- Record the migration version applied remotely:

```bash
npx supabase migration list --linked
```

### Restoration drill (non-production first)

1. Create a **new** Supabase project or use a staging project
2. Restore the SQL dump into that project
3. Re-apply or verify migrations if needed
4. Validate:
   - `public.profiles` rows align with `auth.users`
   - RLS policies, triggers, functions, and grants match expectations
   - Community moderation helpers in `private.*` exist
   - pgTAP tests pass against the restored project when feasible

### Periodic drill

Repeat a restore into a disposable project quarterly. Record duration, blockers, and schema drift.

## Cloudflare R2 (`not-your-manga-media`)

Database metadata lives in PostgreSQL (`manga_covers`, `chapter_pages`). Object bytes live in R2.

### Inventory

- Bucket: `not-your-manga-media`
- Object keys are server-generated (`covers/...`, `pages/...`, staging prefixes)
- Catalogue deletion does not automatically delete R2 objects — run admin cleanup flows

### Restore limitations

- Restoring PostgreSQL **does not** restore missing R2 objects
- Restoring R2 objects **does not** recreate database rows

### Detect drift

| Symptom | Likely cause |
| --- | --- |
| 404 media routes with DB rows present | Missing R2 object |
| R2 objects without DB rows | Failed finalize or orphaned staging |

### Before destructive catalogue actions

1. Export affected manga/chapter metadata
2. Record cover and page ids
3. Preserve panel order (`page_number`) before bulk deletes

## Secrets rotation order

Rotate in this order when compromised:

1. `SUPABASE_SECRET_KEY` (update Worker secret + local ops env)
2. R2 access key pair (`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`)
3. `TURNSTILE_SECRET_KEY`
4. Cloudflare deploy API token (if used)

Update Turnstile and Google OAuth only if their respective secrets were exposed.

Never commit secret values to this runbook or to git.
