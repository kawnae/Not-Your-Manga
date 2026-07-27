# Community moderation (Task 15)

Technical product rules for comments, reports, suspensions, bans, and audit logs.
This is **not** legal advice, automated content classification, or a compliance-grade audit system.

## Comment rules

- Comments attach to exactly one published manga **or** publicly readable chapter.
- Database text is plain text only. Render with React text nodes — never `dangerouslySetInnerHTML`.
- Body length: 1–2000 characters after trim/normalize.
- Newlines are normalized; more than two consecutive newlines collapse to two.
- Null bytes / unsafe control characters are rejected; ordinary Unicode is allowed.
- At most five `http(s)` links per comment.
- **Edit policy:** owners may edit indefinitely while status is `visible`.
- Soft-delete sets `status = deleted_by_user` (no hard delete for ordinary users).

### Comment statuses

| Status | Public | Meaning |
| --- | --- | --- |
| `visible` | Yes | Shown in public lists/counts |
| `hidden` | No | Moderator hide; retained |
| `deleted_by_user` | No | Owner soft-delete |
| `removed_by_moderator` | No | Moderator removal; retained for audit |

Hidden/removed/deleted comments are filtered **server-side**. Do not rely on client filtering.

## Report reason codes

Controlled values (labels are not executable logic):

- `spam`
- `harassment`
- `hate_or_abuse`
- `sexual_content`
- `violence_or_threat`
- `personal_information`
- `copyright`
- `other`

Rules:

- Authentication + community access required.
- Users cannot report their own comments.
- One open/reviewing report per `(comment, reporter, reason)`.
- Reports never auto-hide content and never affect public engagement counts.
- Completion messages are generic; report counts are not public.

## Report lifecycle

`open` → `reviewing` → `actioned` | `dismissed`

Administrators at trusted role + AAL2 resolve via `admin_resolve_comment_report`.

## Moderation actions

Comment: hide / restore / remove  
Report: start review / dismiss / resolve (optionally with comment action)  
User: warn (audit-only) / suspend / ban / reinstate  

Every state-changing admin action writes `moderation_actions` and requires an internal note.

## Suspension and ban

Source of truth: `public.user_moderation_status`.

| Status | Community writes | Privacy export/delete | Public read |
| --- | --- | --- | --- |
| `active` | Allowed | Allowed | Allowed |
| `suspended` (until future timestamp) | Denied | Allowed | Allowed |
| `banned` | Denied | Allowed | Anonymous public read only |

Expired suspensions are treated as inactive **without** a scheduled job rewriting the row.

### Auth ban (secondary)

Permanent product bans also set Supabase Auth `ban_duration` to `876000h` (100 years in hours — Auth has no boolean permanent flag). Reinstatement uses `ban_duration: 'none'`. Existing JWTs may remain until expiry; app + RLS still deny community writes via moderation status.

## Administrator protections

- Cannot suspend/ban self.
- Cannot suspend/ban another administrator (`user_has_admin_role`).
- UI requires typed `BAN` confirmation for permanent bans.
- Actor IDs come from the verified session — never from the browser.

## Audit retention

`moderation_actions` is append-only for API roles (no update/delete grants). It stores safe previous/resulting state JSON, reason codes, and internal notes. It is **not** claimed as an immutable legal ledger.

## Rate limits

In-process `assertAuthRateLimit` applies to comment create/edit/delete/report and admin moderation mutations. This is **isolate-local**, not distributed Cloudflare rate limiting.

### Recommended future Cloudflare rules (manual)

- Rate-limit POSTs to comment/report server-function paths per IP.
- Separate stricter limits for report endpoints.
- Do **not** blanket-block all TanStack server-function traffic.

## Known limitations

- No notifications, DMs, user blocking, appeals dashboard, or AI moderation.
- No distributed rate limiting.
- Auth session revocation after ban is best-effort.
- Account deletion still cascades comments/reports (Task 14).
