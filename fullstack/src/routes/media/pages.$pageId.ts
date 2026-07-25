import { createFileRoute } from "@tanstack/react-router";

import { requireAdmin } from "@/lib/auth/authorize.server";

import {
  loadPageObjectForServe,
  openR2ObjectStream,
} from "@/features/media/media.repository.server";

export const Route = createFileRoute("/media/pages/$pageId")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const url = new URL(request.url);
        const preview = url.searchParams.get("preview") === "1";
        if (preview) {
          try {
            await requireAdmin();
          } catch {
            return new Response(null, { status: 404 });
          }
        }

        const meta = await loadPageObjectForServe(params.pageId, {
          previewAdmin: preview,
        });
        if (!meta) return new Response(null, { status: 404 });

        const ifNoneMatch = request.headers.get("if-none-match");
        if (
          meta.etag &&
          ifNoneMatch &&
          ifNoneMatch.replaceAll('"', "") === meta.etag
        ) {
          return new Response(null, {
            status: 304,
            headers: {
              etag: `"${meta.etag}"`,
              "cache-control": preview
                ? "private, no-store"
                : "public, max-age=31536000, immutable",
            },
          });
        }

        const object = await openR2ObjectStream(meta.objectKey);
        if (!object?.body) return new Response(null, { status: 404 });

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

        return new Response(object.body, { status: 200, headers });
      },
    },
  },
});
