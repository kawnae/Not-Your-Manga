# Data-breach response checklist

Operational readiness only. This is **not** automated OAIC reporting, legal
advice, or a guarantee of regulatory compliance.

**Never store production credentials or secrets in this document.**

## 1. Detect

- Confirm the alert source (user report, Supabase Advisor, Cloudflare, logs, dependency advisory).
- Record time detected, reporter, and initial symptom (no secrets).

## 2. Contain

- Revoke or rotate obviously compromised credentials (Auth/provider secrets, Turnstile secret, deploy tokens).
- Disable abused endpoints or Turnstile widgets if under active attack.
- Prefer temporary containment over destructive data wipes.

## 3. Preserve safe evidence

- Export relevant logs with redaction.
- Snapshot configuration versions (Worker deploy id, migration version).
- Do not copy live secrets into tickets or chat.

## 4. Assess affected systems and data

- Supabase Auth / Postgres tables
- Cloudflare Workers and catalogue-provider access
- Turnstile
- Application logs
- Identify personal data categories likely exposed (email, profile, comments, etc.)

## 5. Rotate affected credentials

- Supabase secret / publishable keys as needed
- Catalogue-provider credentials, if the approved adapter uses them
- Turnstile secret
- Any CI deploy tokens

## 6. Review provider logs

- Supabase Auth and API logs
- Cloudflare Worker/request logs and provider request/error patterns

## 7. Remediate

- Patch the root cause
- Re-deploy only after fix validation
- Re-run Advisors and application tests

## 8. Determine notification obligations

- Owner/legal review decides whether users or authorities must be notified.
- Do **not** claim automated regulator filing from this checklist.

## 9. Notify (when required)

- Give clear, non-alarmist facts: what happened, what data, what users should do.

## 10. Document decisions

- Timeline, containment steps, rotation proof (without secret values), notification decisions.

## 11. Post-incident review

- What failed, what improved, follow-up tasks, owner assignees.
