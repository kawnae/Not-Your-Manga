# Data map and retention schedule (Task 14)

This document is **technical and operational readiness**, not legal advice,
GDPR/CCPA certification, or a guarantee of Australian-law compliance.

## Data map

| Data | Classification | Source | Account deletion behaviour | Export |
| --- | --- | --- | --- | --- |
| Supabase Auth identity (`auth.users`) | Personal / security | Auth | Deleted via admin `deleteUser` | Email only in export |
| Email address | Personal | Auth | Deleted with Auth user | Yes |
| Username / display name | Personal | `profiles` | Cascades from Auth delete | Yes |
| Avatar / Gravatar | N/A | Not used | N/A | N/A |
| `user_roles` | Security / operational | Trusted table | Cascades from Auth delete | No (not personal export content) |
| Ratings | User-generated | `ratings` | Cascades delete | Yes |
| Bookmarks | User-generated | `bookmarks` | Cascades delete | Yes |
| Reading progress | Personal | `reading_progress` | Cascades delete | Yes |
| Comments | User-generated | `comments` | Cascades delete (FK) | Yes |
| Comment reports | User-generated / operational | `comment_reports` | Cascades with reporter/comment | Own reports not yet in export |
| User moderation status | Security / operational | `user_moderation_status` | Cascades with profile | No (internal) |
| Moderation audit actions | Operational | `moderation_actions` | Actor restrict; targets null on delete | No |
| Notification preferences | N/A | Not implemented | N/A | `null` section |
| Legal consent records | Operational / legal evidence | `legal_consent_records` | `user_id` set null; row retained | Yes (while account exists) |
| Auth/security metadata (AMR, AAL, MFA) | Security | Auth | Removed with Auth user | **Never** |
| Server logs | Operational | App logger | Retained per log sink; no PII by design | No |
| R2 user assets | N/A | None today | No per-user R2 objects | No |
| R2 catalogue media | Administrator-owned / public content metadata | `manga_covers` / `chapter_pages` | Retained; `uploaded_by` nulls | No |
| Manga / chapters | Administrator-owned catalogue | `manga` / `chapters` | Retained; `created_by` nulls | No |
| Copyright complaints | Operational | `copyright_complaints` | Retained for dispute handling | No (not requester account data) |
| Deletion request markers | Operational | `account_deletion_requests` | Retained; `user_id` may null | No |

## Retention schedule

| Category | Intended retention | Automation status |
| --- | --- | --- |
| Active account profile + library data | While account exists | Live |
| Deleted account personal rows (profile, ratings, bookmarks, progress, comments, roles) | Removed during account deletion via Auth delete + FK cascades | **Deleted during account deletion** |
| Legal consent after deletion | Keep row with `user_id` null as acceptance evidence | Retained; **not yet** scheduled for purge |
| Account deletion request markers | Keep for retry/audit | Retained; **not yet** scheduled for purge |
| Copyright complaints | Keep until reviewed + operator policy | Manually reviewed; **not yet** automated purge |
| Moderation audit actions | Keep for operator review | Retained; **not yet** automated purge |
| User moderation status | While sanction relevant / account exists | Cascades on account deletion |
| Application structured logs | Operator-defined log sink retention | Provider/host controlled; **not yet** automated in-app |
| Upload staging / failed uploads | Existing abandoned-upload cleanup | Automatically deleted by admin cleanup job when run |
| Supabase / Cloudflare backups | Provider backup windows | **Provider-controlled backup expiry** — not claimed as immediate hard delete |
| Security Auth audit logs | Supabase dashboard / project settings | Provider-controlled |

Clearly: do **not** claim automatic deletion where no job exists. Consent and complaint rows are retained until an operator purge policy is implemented.
