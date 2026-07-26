import {
  applySecurityHeadersToResponse,
  buildSecurityHeaders,
  createRequestNonce,
  isHttpsRequest,
  resolveRequestId,
} from "./security-headers.server.ts";
import { isProductionRuntime } from "./security-config.server.ts";

export type MediaResponseKind = "public" | "private";

/**
 * Shared media route response builder — applies security headers without
 * overriding cache-control / content-type set by the caller.
 */
export function finalizeMediaResponse(
  request: Request,
  response: Response,
  kind: MediaResponseKind,
): Response {
  const nonce = createRequestNonce();
  const headers = buildSecurityHeaders({
    kind: kind === "public" ? "media-public" : "media-private",
    nonce,
    isHttps: isHttpsRequest(request),
    production: isProductionRuntime(),
  });
  headers["X-Request-Id"] = resolveRequestId(request);
  return applySecurityHeadersToResponse(response, headers);
}

export function methodNotAllowed(allow: string): Response {
  return new Response(null, {
    status: 405,
    headers: {
      allow,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
