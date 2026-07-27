import { createFileRoute } from "@tanstack/react-router";

import { resolveRequestId } from "@/lib/security/security-headers.server";

function methodNotAllowed(): Response {
  return new Response(JSON.stringify({ error: "method_not_allowed" }), {
    status: 405,
    headers: {
      allow: "GET, HEAD",
      "cache-control": "no-store",
      "content-type": "application/json; charset=utf-8",
      "x-content-type-options": "nosniff",
    },
  });
}

async function handleHealthz({
  request,
}: {
  request: Request;
}): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return methodNotAllowed();
  }

  return new Response(
    request.method === "HEAD" ? null : JSON.stringify({ status: "ok" }),
    {
      status: 200,
      headers: {
        "cache-control": "no-store",
        "content-type": "application/json; charset=utf-8",
        "x-content-type-options": "nosniff",
        "x-request-id": resolveRequestId(request),
      },
    },
  );
}

export const Route = createFileRoute("/healthz")({
  server: {
    handlers: {
      GET: handleHealthz,
      HEAD: handleHealthz,
      POST: async () => methodNotAllowed(),
      PUT: async () => methodNotAllowed(),
      PATCH: async () => methodNotAllowed(),
      DELETE: async () => methodNotAllowed(),
    },
  },
});
