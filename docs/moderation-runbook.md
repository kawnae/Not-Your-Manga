# Moderation runbook (Task 15)

Operational steps for administrators. Not legal advice.

## Daily queue

1. Open `/admin/comments` (AAL2 required).
2. Filter reports by `open` / `reviewing`.
3. Read the comment context and related manga/chapter.
4. Prefer hide for borderline cases; remove for clear policy violations.
5. Resolve or dismiss the report with an internal note.
6. Escalate repeat offenders via `/admin/users`.

## Temporary suspension

1. Open `/admin/users`, find the account (never the primary admin for practice bans).
2. Choose **Suspend**, set an expiry, enter an internal note.
3. Confirm. The user can still sign in, read publicly, export data, and delete their account.
4. Community writes (comments, reports, ratings, bookmarks, reading progress) fail closed via RLS + app checks.

## Permanent ban

1. Use a **disposable test account** in non-production validation.
2. Choose **Ban**, type `BAN`, enter an internal note.
3. Product state updates `user_moderation_status`; Auth `ban_duration` is set to `876000h` as a secondary signal.
4. Do not delete accounts as a substitute for bans (Task 14 controls deletion).

## Reinstatement

1. Open the user detail panel.
2. Confirm **Reinstate**.
3. Clears product sanction and sets Auth `ban_duration` to `none`.
4. Verify the user can comment again and audit log shows `user_reinstate`.

## Manual appeal / contact

There is no in-app appeals dashboard. Users contact the public support/privacy email from legal pages. Operators review audit history, then reinstate, shorten suspension, or leave the sanction.

## Incident escalation

1. Preserve audit rows (do not attempt manual deletes).
2. Capture request IDs from structured logs (no comment bodies/notes in logs).
3. If Auth ban and product status disagree, treat `user_moderation_status` as source of truth and repair Auth via admin tools.
4. Follow `docs/data-breach-response.md` for security incidents unrelated to content moderation.

## Safety checks before acting

- Target is not yourself.
- Target is not another administrator.
- Internal note is specific enough for a future reviewer.
- Permanent ban confirmation string is required in UI.
