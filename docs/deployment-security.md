# Deployment security

## Cloudflare Worker

- Deploy the generated Nitro Worker using reviewed Wrangler configuration.
- Keep `APP_URL` HTTPS and exact; use `CSP_MODE=enforce` in production.
- Configure public Supabase/Turnstile build values and server-only Supabase/Turnstile/provider secrets in the appropriate scopes.
- Do not expose provider or Supabase secret credentials through `VITE_`, browser bundles, responses, logs, or source maps.
- `PROFILE_MEDIA_BUCKET` is a native R2 binding used only for profile avatars/covers. No S3 access keys are required.

## Catalogue provider

- Enable only an adapter in the approved-provider allow-list.
- Use HTTPS, request timeouts, bounded retries, `Retry-After`, and structured safe errors.
- Obey documented caching, storage, attribution, cover, rate-limit, and commercial-use rules.
- Do not use browser-to-provider requests when the architecture requires server mediation.
- Do not bulk mirror the catalogue or fall back to an unapproved provider.

## Supabase

- Apply migrations through reviewed operations after backup.
- Keep service/admin clients server-only.
- Verify RLS and grants with pgTAP after schema changes.
- Browser roles must never materialize or alter canonical manga references.
- Browser roles have no grants on `profile_media`; raw object keys stay server-only.

## Profile media

- Uploads are authenticated, same-origin, server-mediated, size-bounded, and magic-byte/dimension validated.
- Accepted formats are JPEG, PNG, and WebP; SVG/GIF/HTML are rejected.
- Object keys are derived from the verified user and constrained to `profiles/<user-id>/avatars/` or `profiles/<user-id>/covers/`.
- Account deletion captures and removes current profile objects without logging object keys.

## Edge controls

- Rate-limit public auth and abusive public search surfaces without blocking ordinary server-function traffic.
- Preserve CSRF origin validation for state-changing server operations.
- Keep HSTS, CSP, frame denial, referrer policy, permissions policy, COOP, and no-sniff headers enabled.
- Cache private/auth/tracker responses as `private, no-store` with appropriate `Vary` headers.

Before production, run the release validation and tracker-specific smoke checklist. Do not combine deployment with remote bucket/object deletion.
