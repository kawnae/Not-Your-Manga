# Copyright complaint review / takedown process

Operational readiness only. **Does not claim DMCA or other safe-harbour status.**

## Intake

1. Complaint arrives via `/copyright` form (Turnstile + rate limit) or `PUBLIC_COPYRIGHT_EMAIL`.
2. Row stored in `copyright_complaints` with status `received`.
3. Browser users cannot read complaint contents.

## Review

1. Verify required statements and contact details are present.
2. Locate the referenced manga/chapter/page URL in the catalogue.
3. Decide: no action / restrict / remove catalogue objects via existing admin media delete tools.
4. Update status to `under_review`, then `resolved` or `rejected` (SQL/console; no public UI yet).

## Rules

- Do **not** auto-delete content from an unauthenticated submission alone.
- Do **not** email-enumerate accounts in responses.
- Prefer generic acknowledgements.
- Keep attachments out of scope for this task version.
