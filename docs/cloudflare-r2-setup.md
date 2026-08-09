# Cloudflare R2 profile media

The existing `not-your-manga-media` bucket is bound to the Worker as `PROFILE_MEDIA_BUCKET`. The application uses the native Worker binding, so no R2 access-key ID, secret access key, public bucket, custom domain, or browser CORS policy is required.

## Active namespace

- `profiles/<user-id>/avatars/<version>.<ext>`
- `profiles/<user-id>/covers/<version>.<ext>`

Supabase stores the current object pointers in private `profile_media` rows. Browser roles have no table grants. Reads use same-origin media routes; authenticated uploads pass through the Worker for CSRF, ownership, size, type, magic-byte, and dimension checks.

## Legacy namespace

The tracker application does not read or write these reader-era prefixes:

- `covers/`
- `chapters/`
- `staging/covers/`
- `staging/pages/`

Do not delete them during database or Worker deployment. Inventory and delete them only through a separately approved cleanup after the tracker release and backup/acceptance window.

## Local and deployment checks

```bash
cd fullstack
npm run cf:types
npm run deploy:dry-run
```

Wrangler simulates R2 locally by default. Production binds the existing bucket from `wrangler.jsonc`; no credential values belong in `.env.local`.
