import { createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";
import {
  getResponseHeader,
  setResponseHeader,
} from "@tanstack/react-start/server";

import { renderErrorPage } from "../error-page";
import {
  applyResponseHeaderMap,
  buildPrivateNoStoreHeaderUpdates,
  shouldProtectSessionResponse,
} from "../supabase/cache-headers";
import { matchCsrfOrigin } from "./csrf.server";
import { safeLog } from "./logger.server";
import {
  getRequestNonce,
  runWithSecurityRequestContext,
} from "./request-context.server";
import {
  getTrustedCsrfOrigins,
  isProductionRuntime,
} from "./security-config.server";
import {
  buildSecurityHeaders,
  createRequestNonce,
  isHttpsRequest,
  resolveRequestId,
} from "./security-headers.server";
import { registerSsrNonceGetter } from "./ssr-nonce-bridge";

registerSsrNonceGetter(() => getRequestNonce());

/**
 * Server-only request middleware stack for CSRF, security headers, cache, errors.
 */
export function createSecurityRequestMiddleware() {
  const csrfMiddleware = createCsrfMiddleware({
    filter: (ctx) => ctx.handlerType === "serverFn",
    origin: (value) => matchCsrfOrigin(value, getTrustedCsrfOrigins()),
    referer: (referer) => {
      try {
        return matchCsrfOrigin(
          new URL(referer).origin,
          getTrustedCsrfOrigins(),
        );
      } catch {
        return false;
      }
    },
  });

  const sessionCacheMiddleware = createMiddleware().server(
    async ({ next, request, handlerType }) => {
      const pathname = new URL(request.url).pathname;
      const protect = shouldProtectSessionResponse({ pathname, handlerType });

      if (protect) {
        applyResponseHeaderMap(
          buildPrivateNoStoreHeaderUpdates((name) => getResponseHeader(name)),
          (name, value) => setResponseHeader(name, value),
          (name) => getResponseHeader(name),
        );
      }

      return next();
    },
  );

  const securityHeadersMiddleware = createMiddleware().server(
    async ({ next, request, handlerType }) => {
      const pathname = new URL(request.url).pathname;
      if (pathname.startsWith("/media/")) {
        return next();
      }

      const requestId = resolveRequestId(request);
      const nonce = createRequestNonce();
      const kind = handlerType === "serverFn" ? "server-fn" : "document";

      // Do not pass NODE_ENV-derived development flags — Workers often omit
      // NODE_ENV. Runtime detection fails closed to the production CSP.
      const headers = buildSecurityHeaders({
        kind,
        nonce,
        isHttps: isHttpsRequest(request),
        production: isProductionRuntime(),
      });

      setResponseHeader("X-Request-Id", requestId);
      for (const [name, value] of Object.entries(headers)) {
        setResponseHeader(name, value);
      }

      return runWithSecurityRequestContext({ requestId, nonce }, () => next());
    },
  );

  const errorMiddleware = createMiddleware().server(async ({ next }) => {
    try {
      return await next();
    } catch (error) {
      if (error != null && typeof error === "object" && "statusCode" in error) {
        throw error;
      }
      safeLog("error", {
        event: "unhandled_request_error",
        stage: "error_middleware",
        message: error instanceof Error ? error.name : "unknown",
      });
      return new Response(renderErrorPage(), {
        status: 500,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "private, no-store",
        },
      });
    }
  });

  return [
    csrfMiddleware,
    securityHeadersMiddleware,
    sessionCacheMiddleware,
    errorMiddleware,
  ];
}
