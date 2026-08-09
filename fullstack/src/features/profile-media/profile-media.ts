export const PROFILE_MEDIA_KINDS = ["avatar", "cover"] as const;
export type ProfileMediaKind = (typeof PROFILE_MEDIA_KINDS)[number];

export const PROFILE_MEDIA_LIMITS = {
  avatar: { maxBytes: 5 * 1024 * 1024, minWidth: 128, minHeight: 128 },
  cover: { maxBytes: 10 * 1024 * 1024, minWidth: 640, minHeight: 180 },
} as const;

export const PROFILE_MEDIA_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export type ProfileMediaMimeType = (typeof PROFILE_MEDIA_MIME_TYPES)[number];

const EXTENSION: Record<ProfileMediaMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function profileMediaObjectKey(input: {
  userId: string;
  kind: ProfileMediaKind;
  version: string;
  mimeType: ProfileMediaMimeType;
}): string {
  const folder = input.kind === "avatar" ? "avatars" : "covers";
  return `profiles/${input.userId}/${folder}/${input.version}.${EXTENSION[input.mimeType]}`;
}

export function isOwnedProfileMediaKey(
  key: string,
  userId: string,
  kind: ProfileMediaKind,
): boolean {
  const folder = kind === "avatar" ? "avatars" : "covers";
  return key.startsWith(`profiles/${userId}/${folder}/`);
}

export function profileMediaUrl(
  userId: string,
  kind: ProfileMediaKind,
  revision?: string | number,
): string {
  const base = `/media/profiles/${encodeURIComponent(userId)}/${kind}`;
  return revision == null ? base : `${base}?v=${encodeURIComponent(revision)}`;
}
