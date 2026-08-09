# Cloudflare rate limiting

Rate limiting supplements—not replaces—Turnstile, server validation, provider rate handling, Supabase RLS, and community enforcement.

Prioritize:

- sign-in/sign-up/password recovery and confirmation resend;
- public live search and catalogue search/browse server functions;
- comment/report submissions;
- repeated unauthenticated or invalid server-function requests.

Avoid broad rules that block authenticated tracker updates, OAuth callbacks, MFA transitions, health checks, static assets, or ordinary page navigation. Provider adapters must independently obey their upstream limit and honor `Retry-After`; edge limits cannot make an upstream use compliant.

Validate rules using safe test accounts and confirm 429 responses reveal no credentials, account existence, raw provider response, or internal database details.
