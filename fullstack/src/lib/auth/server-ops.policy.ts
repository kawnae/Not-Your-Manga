/**
 * Classification of current server functions for Task 6 audit.
 * Route guards are UX only — these helpers are the security boundary.
 *
 * Public
 * - testSupabaseConnection (dev/ops; no user data)
 *
 * Optional user
 * - getCurrentUser / getRouteAccessContext / getAdminPortalAccess
 *   (null / signed_out when unauthenticated)
 *
 * Required user
 * - requireUser (server fn wrapper)
 * - updateCurrentUserProfile
 * - checkUsernameAvailability (rate-limited; no ownership mutation of others)
 * - checkEmailAvailability (rate-limited; Auth Admin email filter)
 * - signOut (session-scoped)
 * - deleteOwnAccount (recent auth; admins blocked; Auth admin deleteUser)
 *
 * Auth entry (create session; not requireUser)
 * - signIn, signUp, exchangeAuthCode, startGoogleOAuth
 *
 * Required admin
 * - getAdminPortalBootstrap → requireAdmin()
 *
 * Future private user ops → requireUser()
 * Future admin mutations → requireAdmin()
 * Never trust browser-supplied user_id, role, or ownership IDs.
 */
export {};
