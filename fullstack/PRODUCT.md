# NotYourManga product definition

## Product

NotYourManga is a calm, minimal manga, manhwa, and manhua tracking and discovery product. It gives people a focused place to find titles, organise what they plan to read, record progress manually, rate titles locally, and participate in respectful manga-level discussion.

NotYourManga is not a content reader or distribution service. It does not host chapters, panels, or page images.

## People it serves

- Readers who use authorised external sources and want one clean tracking surface
- People discovering manga, manhwa, and manhua by title, creator, format, status, and genre
- List-oriented users who need clear Reading, Completed, On-Hold, Plan to Read, and Dropped states
- Community members who want local ratings and spoiler-aware discussion
- Moderators managing reports and account enforcement without catalogue-publishing duties

## Core jobs

1. Discover a title through provider-backed search, browse, trending/current, random, or related results.
2. Understand its synopsis, creators, format, status, genres, release year, and known totals.
3. Add it to a personal list and choose a persisted status.
4. Update chapter and volume progress manually, including when totals are unknown.
5. Give a NotYourManga 1–5 rating that remains distinct from provider scores.
6. Comment on the manga, report abuse, and receive consistent moderation protections.
7. Review a durable personal overview, activity history, comments, and lifetime chapter total.

## Positioning

The product should feel composed rather than gamified: low visual noise, deliberate hierarchy, restrained motion, and predictable controls. Tracking and discovery remain primary. Community features support those jobs without overwhelming them.

## Product principles

- **Tracker first.** Every core route helps discovery, list organisation, progress, ratings, or discussion.
- **Calm by default.** Avoid noisy dashboards, manipulative streaks, and excessive badges.
- **Explicit state.** Status, progress, local versus provider data, stale metadata, and failed mutations are understandable.
- **No catalogue mirroring.** Search/browse remain transient; only locally relevant normalized references are persisted.
- **Stable ownership.** Local data attaches to an internal manga UUID, not directly to external IDs.
- **Manual truth.** Users control progress. Unknown totals and ongoing series are valid states.
- **Permanent lifetime history.** Lifetime chapters never decrease when a current value is lowered or a title is removed.
- **Local community identity.** NotYourManga ratings/comments are local product data and are not blended with provider scores.
- **Safety without hidden authority.** Auth, ownership, community status, and admin AAL2 are verified server-side and enforced by RLS.
- **Respect content rights.** The application points people toward metadata and tracking; it does not distribute readable works.

## Interaction and visual direction

- Preserve the existing minimal monochrome/green design language and responsive site width.
- Prefer flat website-background sections, dividers, readable type, and subtle hover lift over ornamental cards.
- Motion should explain state changes: tab content loading, FAQ/filter disclosure, and status selection—not decorate the page.
- Keep destructive, security, and moderation actions visibly distinct and confirmation-based.
- Provider failures should degrade into clear empty/error states; do not silently show fabricated results.

## Accessibility

- All discovery, tracker, rating, comment, and moderation actions must be keyboard reachable.
- Maintain visible focus states and semantic labels for icon controls.
- Do not rely on colour alone for status, selection, errors, suspension, or destructive intent.
- Ensure light/dark/system themes meet text and control contrast requirements.
- Respect reduced-motion preferences and avoid motion that interrupts list-review or metadata-comparison sessions.
- Preserve headings, landmarks, live status messaging, and meaningful empty/error copy.
- Cover images require useful title-based alternative text where they convey the manga identity; decorative imagery should be empty-alt.

## Data boundaries

Provider data: normalized metadata used for discovery and lightweight local references, under an approved provider’s current terms.

Profile media: user-supplied avatar and profile-cover images stored in a private application R2 namespace and served through same-origin routes.

NotYourManga data: accounts, profiles, list state, manual progress, lifetime aggregates, local ratings, comments, reports, sanctions, and audit records.

The browser communicates through TanStack Start. Provider credentials, Supabase secret credentials, and privileged admin operations remain server-only.

## Success criteria

- A user can find a title and persist all tracker state without encountering a hosted reader.
- Refreshing or returning later preserves list status and manual progress.
- Search/browse/detail do not expose provider raw payloads or credentials.
- Existing ratings, manga comments, chapter-comment context, reports, and moderation remain usable after migration.
- Admin surfaces contain user management, comment moderation, and security—but no publishing or uploads.
- Production refuses to claim readiness until a legally/technically approved provider adapter is configured.
