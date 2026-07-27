import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { buildRobotsTxt } from "./lib/seo/robots.server";
import { buildSitemapXml } from "./lib/seo/sitemap.server";
import { safeLog } from "./lib/security/logger.server";
import { resolveRequestId } from "./lib/security/security-headers.server";

type ServerEntry = {
  fetch: (
    request: Request,
    env: unknown,
    ctx: unknown,
  ) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(
  request: Request,
  response: Response,
): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  const requestId = resolveRequestId(request);
  const captured = consumeLastCapturedError();
  safeLog("error", {
    event: "h3_swallowed_ssr_error",
    requestId,
    stage: "server_entry",
    message:
      captured instanceof Error
        ? captured.name
        : typeof captured === "string"
          ? captured.slice(0, 80)
          : "HTTPError",
  });
  return new Response(renderErrorPage(requestId), {
    status: 500,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      pragma: "no-cache",
      expires: "0",
      "x-request-id": requestId,
      "x-content-type-options": "nosniff",
    },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as {
      unhandled?: unknown;
      message?: unknown;
    };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

async function serveSeoAsset(
  request: Request,
  pathname: string,
): Promise<Response | null> {
  const requestId = resolveRequestId(request);
  const baseHeaders = {
    "x-request-id": requestId,
    "x-content-type-options": "nosniff",
  };

  if (pathname === "/robots.txt") {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: {
          ...baseHeaders,
          allow: "GET, HEAD",
          "cache-control": "no-store",
          "content-type": "text/plain; charset=utf-8",
        },
      });
    }

    const body = buildRobotsTxt();
    return new Response(request.method === "HEAD" ? null : body, {
      status: 200,
      headers: {
        ...baseHeaders,
        "cache-control": "public, max-age=3600",
        "content-type": "text/plain; charset=utf-8",
      },
    });
  }

  if (pathname === "/sitemap.xml") {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: {
          ...baseHeaders,
          allow: "GET, HEAD",
          "cache-control": "no-store",
          "content-type": "text/plain; charset=utf-8",
        },
      });
    }

    const body = await buildSitemapXml();
    return new Response(request.method === "HEAD" ? null : body, {
      status: 200,
      headers: {
        ...baseHeaders,
        "cache-control": "public, max-age=3600",
        "content-type": "application/xml; charset=utf-8",
      },
    });
  }

  return null;
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const requestId = resolveRequestId(request);
    try {
      const seoResponse = await serveSeoAsset(
        request,
        new URL(request.url).pathname,
      );
      if (seoResponse) return seoResponse;

      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(request, response);
    } catch (error) {
      safeLog("error", {
        event: "worker_fetch_error",
        requestId,
        stage: "server_entry",
        message: error instanceof Error ? error.name : "unknown",
      });
      return new Response(renderErrorPage(requestId), {
        status: 500,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "private, no-store",
          pragma: "no-cache",
          expires: "0",
          "x-request-id": requestId,
          "x-content-type-options": "nosniff",
        },
      });
    }
  },
};
