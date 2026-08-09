import { createAdminClient } from "@/lib/supabase/admin.server";
import { safeLog } from "@/lib/security/logger.server";

import {
  isOwnedProfileMediaKey,
  profileMediaObjectKey,
  type ProfileMediaKind,
  type ProfileMediaMimeType,
} from "./profile-media.ts";

type ProfileMediaRow = {
  user_id: string;
  avatar_object_key: string | null;
  cover_object_key: string | null;
};

type DevelopmentObject = {
  body: ArrayBuffer;
  contentType: string;
  etag: string;
};

type DatabaseError = {
  code?: string;
  message?: string;
};

function isMissingProfileMediaSchema(error: DatabaseError): boolean {
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /profile_media.*(?:does not exist|schema cache)/i.test(error.message ?? "")
  );
}

function developmentBucket(): R2Bucket {
  const host = globalThis as typeof globalThis & {
    __nymProfileMedia?: Map<string, DevelopmentObject>;
  };
  const store = (host.__nymProfileMedia ??= new Map());
  return {
    async get(key: string) {
      const object = store.get(key);
      if (!object) return null;
      const bytes = object.body.slice(0);
      return {
        key,
        version: "development",
        size: bytes.byteLength,
        etag: object.etag,
        httpEtag: `"${object.etag}"`,
        uploaded: new Date(),
        httpMetadata: { contentType: object.contentType },
        customMetadata: {},
        range: undefined,
        storageClass: "Standard",
        checksums: {},
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(bytes));
            controller.close();
          },
        }),
        bodyUsed: false,
        writeHttpMetadata() {},
        arrayBuffer: async () => bytes.slice(0),
        text: async () => new TextDecoder().decode(bytes),
        json: async () => JSON.parse(new TextDecoder().decode(bytes)),
        blob: async () => new Blob([bytes], { type: object.contentType }),
      } as unknown as R2ObjectBody;
    },
    async put(
      key: string,
      value: ArrayBuffer | ArrayBufferView | string | ReadableStream | Blob,
      options?: R2PutOptions,
    ) {
      if (!(value instanceof ArrayBuffer))
        throw new Error(
          "Development profile storage accepts buffered uploads only.",
        );
      const etag = crypto.randomUUID().replaceAll("-", "");
      const httpMetadata = options?.httpMetadata;
      store.set(key, {
        body: value.slice(0),
        contentType:
          (httpMetadata instanceof Headers
            ? httpMetadata.get("content-type")
            : httpMetadata?.contentType) ?? "application/octet-stream",
        etag,
      });
      return {
        key,
        version: "development",
        size: value.byteLength,
        etag,
        httpEtag: `"${etag}"`,
        uploaded: new Date(),
        checksums: {},
        storageClass: "Standard",
        writeHttpMetadata() {},
      } as unknown as R2Object;
    },
    async delete(keys: string | string[]) {
      for (const key of Array.isArray(keys) ? keys : [keys]) store.delete(key);
    },
  } as R2Bucket;
}

async function profileBucket(): Promise<R2Bucket> {
  try {
    const { env } = await import("cloudflare:workers");
    if (env.PROFILE_MEDIA_BUCKET) return env.PROFILE_MEDIA_BUCKET;
  } catch {
    if (process.env.NODE_ENV === "development") return developmentBucket();
  }
  if (process.env.NODE_ENV === "development") return developmentBucket();
  throw new Error("PROFILE_MEDIA_BUCKET is unavailable.");
}

function columnFor(kind: ProfileMediaKind) {
  return kind === "avatar" ? "avatar_object_key" : "cover_object_key";
}

export async function getProfileMediaRow(
  userId: string,
): Promise<ProfileMediaRow | null> {
  const { data, error } = await createAdminClient()
    .from("profile_media")
    .select("user_id, avatar_object_key, cover_object_key")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    // During local development the app may temporarily target an environment
    // that has not received the additive profile-media migration yet. Treat
    // that exact state as "no custom image" so avatar fallbacks do not emit a
    // stream of 503s. Other storage/database errors continue to fail closed.
    if (
      process.env.NODE_ENV === "development" &&
      isMissingProfileMediaSchema(error)
    )
      return null;
    throw new Error("Unable to load profile media.");
  }
  return (data as ProfileMediaRow | null) ?? null;
}

export async function openProfileMedia(
  userId: string,
  kind: ProfileMediaKind,
): Promise<R2ObjectBody | null> {
  const row = await getProfileMediaRow(userId);
  const key = row?.[columnFor(kind)] ?? null;
  if (!key || !isOwnedProfileMediaKey(key, userId, kind)) return null;
  return profileBucket().then((bucket) => bucket.get(key));
}

export async function replaceProfileMedia(input: {
  userId: string;
  kind: ProfileMediaKind;
  body: ArrayBuffer;
  mimeType: ProfileMediaMimeType;
}): Promise<void> {
  const key = profileMediaObjectKey({
    userId: input.userId,
    kind: input.kind,
    version: crypto.randomUUID(),
    mimeType: input.mimeType,
  });
  const bucket = await profileBucket();
  const previous = await getProfileMediaRow(input.userId);
  const previousKey = previous?.[columnFor(input.kind)] ?? null;

  await bucket.put(key, input.body, {
    httpMetadata: {
      contentType: input.mimeType,
      cacheControl: "public, max-age=0, must-revalidate",
    },
    customMetadata: { userId: input.userId, kind: input.kind },
  });

  const column = columnFor(input.kind);
  const { error } = await createAdminClient()
    .from("profile_media")
    .upsert(
      { user_id: input.userId, [column]: key },
      { onConflict: "user_id" },
    );
  if (error) {
    await bucket.delete(key).catch(() => undefined);
    throw new Error("Unable to save profile media.");
  }

  if (
    previousKey &&
    previousKey !== key &&
    isOwnedProfileMediaKey(previousKey, input.userId, input.kind)
  ) {
    await bucket.delete(previousKey).catch(() => {
      safeLog("warn", {
        event: "profile_media_previous_delete_failed",
        stage: input.kind,
      });
    });
  }
}

export async function removeProfileMedia(
  userId: string,
  kind: ProfileMediaKind,
): Promise<void> {
  const row = await getProfileMediaRow(userId);
  const column = columnFor(kind);
  const key = row?.[column] ?? null;
  if (!row || !key) return;

  const { error } = await createAdminClient()
    .from("profile_media")
    .update({ [column]: null })
    .eq("user_id", userId);
  if (error) throw new Error("Unable to remove profile media.");

  if (isOwnedProfileMediaKey(key, userId, kind)) {
    await (await profileBucket()).delete(key).catch(() => {
      safeLog("warn", { event: "profile_media_delete_failed", stage: kind });
    });
  }
}

export async function captureProfileMediaKeysForDeletion(
  userId: string,
): Promise<string[]> {
  const row = await getProfileMediaRow(userId);
  if (!row) return [];
  return [
    [row.avatar_object_key, "avatar"],
    [row.cover_object_key, "cover"],
  ]
    .filter(
      (entry): entry is [string, ProfileMediaKind] =>
        typeof entry[0] === "string",
    )
    .filter(([key, kind]) => isOwnedProfileMediaKey(key, userId, kind))
    .map(([key]) => key);
}

export async function deleteCapturedProfileMedia(
  keys: string[],
): Promise<void> {
  if (keys.length === 0) return;
  await (await profileBucket()).delete(keys);
}
