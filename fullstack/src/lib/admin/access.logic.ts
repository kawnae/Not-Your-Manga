/**
 * Pure admin redirect helpers live in `../auth/route-access`.
 * This module re-exports presentation types used by admin UI.
 */
export {
  decideAdminEntryAccess,
  decideAdminRouteAccess,
  toAdminPortalAccess,
  type AdminPortalAccess,
  type RouteDecision as AdminRedirectDecision,
} from "../auth/route-access.ts";
