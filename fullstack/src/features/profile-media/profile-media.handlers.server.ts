import { requireUser } from "@/lib/auth/authorize.server";
import { matchCsrfOrigin } from "@/lib/security/csrf.server";
import { getTrustedCsrfOrigins } from "@/lib/security/security-config.server";

import {
  PROFILE_MEDIA_LIMITS,
  type ProfileMediaKind,
} from "./profile-media.ts";
import {
  openProfileMedia,
  removeProfileMedia,
  replaceProfileMedia,
} from "./profile-media.server.ts";
import {
  ProfileMediaValidationError,
  validateProfileImage,
} from "./profile-media.validation.ts";

function json(status: number, value: unknown, extra?: HeadersInit): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      "cache-control": "no-store",
      "content-type": "application/json; charset=utf-8",
      "x-content-type-options": "nosniff",
      ...extra,
    },
  });
}

function validMutationOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return Boolean(origin && matchCsrfOrigin(origin, getTrustedCsrfOrigins()));
}

export async function serveProfileMedia(input: {
  request: Request;
  userId: string;
  kind: ProfileMediaKind;
}): Promise<Response> {
  let object: R2ObjectBody | null;
  try {
    object = await openProfileMedia(input.userId, input.kind);
  } catch {
    return new Response(null, {
      status: 503,
      headers: {
        "cache-control": "no-store",
        "retry-after": "30",
        "x-content-type-options": "nosniff",
      },
    });
  }
  if (!object?.body) {
    return new Response(null, {
      status: 404,
      headers: { "cache-control": "public, max-age=30" },
    });
  }
  if (input.request.headers.get("if-none-match") === object.httpEtag) {
    return new Response(null, {
      status: 304,
      headers: {
        etag: object.httpEtag,
        "cache-control": "public, max-age=0, must-revalidate",
      },
    });
  }
  const headers = new Headers({
    "content-type":
      object.httpMetadata?.contentType ?? "application/octet-stream",
    "content-length": String(object.size),
    "cache-control": "public, max-age=0, must-revalidate",
    "x-content-type-options": "nosniff",
    etag: object.httpEtag,
  });
  return new Response(input.request.method === "HEAD" ? null : object.body, {
    status: 200,
    headers,
  });
}

export async function mutateOwnProfileMedia(input: {
  request: Request;
  kind: ProfileMediaKind;
}): Promise<Response> {
  if (!validMutationOrigin(input.request))
    return json(403, { error: "Request origin was not accepted." });

  let user;
  try {
    user = await requireUser();
  } catch {
    return json(401, { error: "Sign in to update your profile image." });
  }

  if (input.request.method === "DELETE") {
    await removeProfileMedia(user.id, input.kind);
    return json(200, { ok: true });
  }

  const maxBytes = PROFILE_MEDIA_LIMITS[input.kind].maxBytes;
  const contentLength = Number(
    input.request.headers.get("content-length") ?? 0,
  );
  if (contentLength > maxBytes + 1024 * 1024)
    return json(413, { error: "That upload is too large." });

  try {
    const data = await input.request.formData();
    const file = data.get("file");
    if (!(file instanceof File))
      return json(400, { error: "Choose an image to upload." });
    const body = await file.arrayBuffer();
    const metadata = validateProfileImage({
      bytes: new Uint8Array(body),
      declaredMimeType: file.type,
      kind: input.kind,
    });
    await replaceProfileMedia({
      userId: user.id,
      kind: input.kind,
      body,
      mimeType: metadata.mimeType,
    });
    return json(200, { ok: true, revision: crypto.randomUUID() });
  } catch (error) {
    if (error instanceof ProfileMediaValidationError)
      return json(400, { error: error.message });
    return json(503, {
      error: "Profile image storage is temporarily unavailable.",
    });
  }
}

export function profileMediaMethodNotAllowed(allow: string): Response {
  return json(405, { error: "method_not_allowed" }, { allow });
}
