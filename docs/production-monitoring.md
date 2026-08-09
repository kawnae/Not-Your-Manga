# Production monitoring

NotYourManga uses Cloudflare Workers, Supabase, Turnstile, and an approved external catalogue provider. Monitoring must distinguish provider degradation from local tracker/auth failures without logging secrets or personal content unnecessarily.

## Signals

- Worker request/error/latency rates by public, auth, tracker, moderation, and provider-BFF operation
- Provider timeout, unavailable, rate-limited, bad-response, and not-configured codes
- Supabase connection/query errors, RLS denials, auth failures, and migration health
- Tracker mutation success/failure and aggregate-trigger errors (counts only)
- Comment/report/moderation failures and admin AAL2 gate failures
- Turnstile validation failures and CSP reports
- `/healthz` availability (liveness only; no provider/database probe)

Never log provider credentials, Supabase tokens, cookies, Authorization headers, Turnstile tokens, email addresses, raw provider payloads, comment bodies, or full request URLs containing sensitive query values. Use safe request IDs and structured codes.

## Alerts

- sustained Worker 5xx or latency increase;
- provider 429/timeout/unavailable rate over the documented adapter budget;
- tracker/comment mutation error spike;
- auth callback/session error spike;
- admin authorization anomalies;
- database connection exhaustion or failed migration checks;
- CSP/security-header regression.

Provider outages should produce graceful application states; do not switch to an unapproved API or bulk cache provider data as an emergency workaround.
