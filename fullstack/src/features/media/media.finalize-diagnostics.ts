/**
 * Safe, structured diagnostics for media finalization failures.
 * Never include object keys, URLs, filenames, tokens, credentials,
 * raw SQL messages, or user IDs.
 */

export type MediaFinalizeKind = "cover" | "page";

export type MediaFinalizeFailureStage =
  "r2_promotion" | "database_finalization" | "cleanup";

export type MediaFinalizeFailureLog = {
  event: "media_finalize_failed";
  mediaKind: MediaFinalizeKind;
  stage: MediaFinalizeFailureStage;
  supabaseCode: string | null;
};

export function buildMediaFinalizeFailureLog(input: {
  mediaKind: MediaFinalizeKind;
  stage: MediaFinalizeFailureStage;
  supabaseCode?: string | null;
}): MediaFinalizeFailureLog {
  return {
    event: "media_finalize_failed",
    mediaKind: input.mediaKind,
    stage: input.stage,
    supabaseCode: input.supabaseCode ?? null,
  };
}

export function logMediaFinalizeFailure(input: {
  mediaKind: MediaFinalizeKind;
  stage: MediaFinalizeFailureStage;
  supabaseCode?: string | null;
}): MediaFinalizeFailureLog {
  const entry = buildMediaFinalizeFailureLog(input);
  console.info(JSON.stringify(entry));
  return entry;
}

/** Extract a safe PostgREST/Postgres error code when present. */
export function safeSupabaseErrorCode(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" && code.length > 0 && code.length <= 32
    ? code
    : null;
}
