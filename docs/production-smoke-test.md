# Production manual smoke-test checklist

Execute after deployment to `https://app.notyourmanga.workers.dev`. Use disposable accounts for destructive moderation tests.

## Public

- [ ] Homepage loads (SSR)
- [ ] Published catalogue lists manga
- [ ] Manga detail page shows synopsis, genres, chapters
- [ ] Cover images load via `/media/covers/*`
- [ ] Chapter list links work
- [ ] Reader shows panels in order
- [ ] Previous / next chapter navigation works
- [ ] Unknown route shows “Page not found”
- [ ] `/terms`, `/privacy`, `/cookies`, `/copyright` return 404
- [ ] Light and dark themes
- [ ] Mobile, tablet, laptop, desktop layouts
- [ ] `/robots.txt` references sitemap
- [ ] `/sitemap.xml` lists homepage and published manga
- [ ] `/healthz` returns `{"status":"ok"}`

## Authentication

- [ ] Email sign-up
- [ ] Confirmation email received
- [ ] Confirmation resend
- [ ] Email sign-in
- [ ] Username sign-in
- [ ] Invalid credentials show generic error
- [ ] Google OAuth new account
- [ ] Google OAuth existing account
- [ ] OAuth cancellation returns safely
- [ ] Profile onboarding saves username/display name
- [ ] Sign-out
- [ ] Refresh keeps session
- [ ] Forgot password email
- [ ] Password recovery completion
- [ ] Password update in security settings
- [ ] Global sign-out
- [ ] Turnstile challenge on public auth
- [ ] Safe redirect after sign-in (`redirect` param)

## MFA and administration

- [ ] Admin sign-in
- [ ] AAL1 admin blocked from `/admin`
- [ ] MFA enrollment
- [ ] MFA verification
- [ ] AAL2 admin access
- [ ] Manga CRUD
- [ ] Chapter CRUD
- [ ] Cover upload and replacement
- [ ] Chapter panel batch upload
- [ ] Page reordering
- [ ] Upload cancellation and cleanup
- [ ] Publish manga/chapter to public catalogue
- [ ] Admin comments moderation
- [ ] Comment reports queue
- [ ] User suspension
- [ ] User ban
- [ ] Reinstatement
- [ ] Audit log entries on Users page

## User activity

- [ ] Add bookmark from manga detail
- [ ] Remove bookmark
- [ ] Library shows bookmarked titles
- [ ] Reading progress updates in reader
- [ ] Post comment
- [ ] Spoiler comment markup
- [ ] Edit own comment
- [ ] Report comment (seven reasons)
- [ ] Suspended user denied community actions
- [ ] Banned user denied community actions

## Security and operations

- [ ] CSP enforced (`content-security-policy`, not report-only)
- [ ] Security headers present (`X-Content-Type-Options`, `X-Request-Id`)
- [ ] Authenticated routes use private cache headers
- [ ] No secrets in HTML, JS bundles, or network payloads
- [ ] Generic 500 page (no stack traces)
- [ ] Request IDs in responses
- [ ] Cloudflare Worker logs show no unexpected errors
- [ ] Supabase logs clean for test accounts
- [ ] Supabase Security / Performance Advisors reviewed
- [ ] R2 presigned upload CORS works for admin

## Sign-off

| Role | Name | Date | Result |
| --- | --- | --- | --- |
| Operator | | | |
| Reviewer | | | |
