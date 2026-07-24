import {
  createCsrfMiddleware,
  createMiddleware,
  createStart,
} from "@tanstack/react-start";
import {
  getResponseHeader,
  setResponseHeader,
} from "@tanstack/react-start/server";

import { renderErrorPage } from "./lib/error-page";
import {
  applyResponseHeaderMap,
  buildPrivateNoStoreHeaderUpdates,
  shouldProtectSessionResponse,
} from "./lib/supabase/cache-headers";

const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

/**
 * Root layout resolves the current user for every document response, and
 * server functions may refresh cookies. Mark those responses private/no-store
 * centrally. Public hashed assets keep normal caching.
 */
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

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "private, no-store",
      },
    });
  }
});

export const startInstance = createStart(() => ({
  requestMiddleware: [csrfMiddleware, sessionCacheMiddleware, errorMiddleware],
}));
