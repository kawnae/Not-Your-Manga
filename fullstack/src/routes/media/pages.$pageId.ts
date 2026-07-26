import { createFileRoute } from "@tanstack/react-router";

import { requireAdmin } from "@/lib/auth/authorize.server";
import {
  finalizeMediaResponse,
  methodNotAllowed,
} from "@/lib/security/media-response.server";

import {
  loadPageObjectForServe,
  openR2ObjectStream,
} from "@/features/media/media.repository.server";

async function servePage({
  request,
  params,
}: {
  request: Request;
  params: { pageId: string };
}): Promise<Response> {
  const url = new URL(request.url);
  const preview = url.searchParams.get("preview") === "1";
  if (preview) {
    try {
      await requireAdmin();
    } catch {
      return finalizeMediaResponse(
        request,
        new Response(null, { status: 404 }),
        "private",
      );
    }
  }

  const meta = await loadPageObjectForServe(params.pageId, {
    previewAdmin: preview,
  });
  if (!meta) {
    return finalizeMediaResponse(
      request,
      new Response(null, { status: 404 }),
      preview ? "private" : "public",
    );
  }

  const ifNoneMatch = request.headers.get("if-none-match");
  if (
    meta.etag &&
    ifNoneMatch &&
    ifNoneMatch.replaceAll('"', "") === meta.etag
  ) {
    return finalizeMediaResponse(
      request,
      new Response(null, {
        status: 304,
        headers: {
          etag: `"${meta.etag}"`,
          "cache-control": preview
            ? "private, no-store"
            : "public, max-age=31536000, immutable",
        },
      }),
      preview ? "private" : "public",
    );
  }

  if (request.method === "HEAD") {
    const headers = new Headers({
      "content-type": meta.mimeType,
      "x-content-type-options": "nosniff",
      "cache-control": preview
        ? "private, no-store"
        : "public, max-age=31536000, immutable",
      "accept-ranges": "bytes",
    });
    if (meta.etag) headers.set("etag", `"${meta.etag}"`);
    if (meta.fileSizeBytes != null) {
      headers.set("content-length", String(meta.fileSizeBytes));
    }
    return finalizeMediaResponse(
      request,
      new Response(null, { status: 200, headers }),
      preview ? "private" : "public",
    );
  }

  const object = await openR2ObjectStream(meta.objectKey);
  if (!object?.body) {
    return finalizeMediaResponse(
      request,
      new Response(null, { status: 404 }),
      preview ? "private" : "public",
    );
  }

  const headers = new Headers({
    "content-type": meta.mimeType,
    "x-content-type-options": "nosniff",
    "cache-control": preview
      ? "private, no-store"
      : "public, max-age=31536000, immutable",
    "accept-ranges": "bytes",
  });
  if (meta.etag) headers.set("etag", `"${meta.etag}"`);
  if (meta.fileSizeBytes != null) {
    headers.set("content-length", String(meta.fileSizeBytes));
  }

  return finalizeMediaResponse(
    request,
    new Response(object.body, { status: 200, headers }),
    preview ? "private" : "public",
  );
}

export const Route = createFileRoute("/media/pages/$pageId")({
  server: {
    handlers: {
      GET: servePage,
      HEAD: servePage,
      POST: async () => methodNotAllowed("GET, HEAD"),
      PUT: async () => methodNotAllowed("GET, HEAD"),
      PATCH: async () => methodNotAllowed("GET, HEAD"),
      DELETE: async () => methodNotAllowed("GET, HEAD"),
    },
  },
});
