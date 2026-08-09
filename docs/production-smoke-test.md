# Production smoke test

Run after an approved provider adapter is configured, migrations are applied through reviewed release operations, and the Worker deployment succeeds. Do not use this checklist to approve a provider’s terms.

## Public discovery

- [ ] `/healthz` returns liveness without secrets or dependency details.
- [ ] Home discovery loads through the provider server boundary.
- [ ] Browse pagination works and provider failures show a safe error state.
- [ ] Search by title and filters works; live search debounces and navigates correctly.
- [ ] Current/random discovery resolves safely and falls back when no candidate exists.
- [ ] Manga detail displays normalized metadata, creator/genre/totals, local rating/tracked/comment aggregates, and any required attribution.
- [ ] Cover images load only from approved CSP/provider origins or same-origin assets.
- [ ] Related titles work where supported and degrade safely where unsupported.
- [ ] No reader, hosted chapter, media-delivery, or publishing route is reachable.

## Authentication and tracker

- [ ] Email/password and Google OAuth complete through SSR cookie sessions.
- [ ] Incomplete profiles reach onboarding; complete profiles reach `/library`.
- [ ] Add a manga to the list and select each of the five statuses.
- [ ] Refresh confirms persisted status, chapter progress, and volume progress.
- [ ] Decrease progress and remove/re-add the title; lifetime chapters do not decrease or double-count.
- [ ] Library Overview/List/Activity/Comments tabs load in-section and show real status filters.
- [ ] A local 1–5 rating persists and updates local aggregate copy without provider score blending.
- [ ] Signed-out tracker controls direct the user to sign in.

## Profile media

- [ ] JPEG, PNG, and WebP avatar uploads work from Settings; unsupported or undersized files fail safely.
- [ ] Profile cover upload/removal updates Settings and Library without exposing an R2 object key.
- [ ] Public media reads return no-sniff and revalidation headers.
- [ ] Account deletion removes the current avatar and cover objects.

## Community and enforcement

- [ ] Create/edit/delete a manga comment and verify visible-comment statistics.
- [ ] Migrated legacy chapter comments show manga-level placement with subtle chapter context.
- [ ] Report another user’s visible comment; duplicate unresolved reports are rejected safely.
- [ ] Admin AAL2 can review reports, hide/restore/remove comments, and audits are recorded.
- [ ] Suspend/ban/reinstate an ordinary account and confirm tracker/community writes fail or resume as intended.

## Settings and security

- [ ] Light, dark, and System themes work; System follows a live OS appearance change.
- [ ] Profile/security settings tabs load and account deletion copy matches tracker cascades.
- [ ] Admin sign-in requires trusted role and TOTP AAL2; ordinary users remain denied.
- [ ] CSRF, Turnstile, CSP, HSTS, frame, referrer, and permissions headers match the production runbook.
- [ ] No server/provider/Supabase secret or raw provider payload appears in client assets, responses, or logs.

## Operational acceptance

- [ ] Production preflight passes—including an adapter name present in the approved-provider allow-list.
- [ ] Supabase schema/types match the reviewed migration.
- [ ] Error/log dashboards contain request IDs and safe structured provider codes, never credentials or signed URLs.
- [ ] Sitemap includes static pages and locally materialized manga only; it does not bulk-crawl the provider.
