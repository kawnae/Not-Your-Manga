import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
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

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const requestId = resolveRequestId(request);
    try {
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
