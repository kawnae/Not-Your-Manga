export type MediaErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "UNSUPPORTED_FORMAT"
  | "FILE_TOO_LARGE"
  | "INVALID_DIMENSIONS"
  | "MIME_MISMATCH"
  | "EXPIRED_INTENT"
  | "MISSING_OBJECT"
  | "INCOMPLETE_BATCH"
  | "DUPLICATE_PAGE"
  | "PROMOTION_FAILED"
  | "R2_UNAVAILABLE"
  | "CLEANUP_FAILED"
  | "FINALIZATION_FAILED"
  | "UNEXPECTED";

export type MediaError = {
  code: MediaErrorCode;
  message: string;
  field?: string;
};

export type MediaResult<T> =
  { ok: true; data: T } | { ok: false; error: MediaError };

export function mediaOk<T>(data: T): MediaResult<T> {
  return { ok: true, data };
}

export function mediaFail<T = never>(error: MediaError): MediaResult<T> {
  return { ok: false, error };
}

export function isMediaError(value: unknown): value is MediaError {
  return (
    typeof value === "object" &&
    value !== null &&
    "code" in value &&
    "message" in value
  );
}

export function mediaUnauthorized(message = "Sign in required."): MediaError {
  return { code: "UNAUTHORIZED", message };
}

export function mediaForbidden(
  message = "Administrator access with verified MFA is required.",
): MediaError {
  return { code: "FORBIDDEN", message };
}

export function mediaNotFound(message = "Not found."): MediaError {
  return { code: "NOT_FOUND", message };
}

export function mediaValidation(message: string, field?: string): MediaError {
  return { code: "VALIDATION", message, field };
}

export function mediaUnsupportedFormat(
  message = "Unsupported image format.",
): MediaError {
  return { code: "UNSUPPORTED_FORMAT", message };
}

export function mediaFileTooLarge(message = "File is too large."): MediaError {
  return { code: "FILE_TOO_LARGE", message };
}

export function mediaInvalidDimensions(
  message = "Image dimensions are invalid.",
): MediaError {
  return { code: "INVALID_DIMENSIONS", message };
}

export function mediaMimeMismatch(
  message = "File content does not match the declared type.",
): MediaError {
  return { code: "MIME_MISMATCH", message };
}

export function mediaExpiredIntent(
  message = "Upload expired. Start a new upload.",
): MediaError {
  return { code: "EXPIRED_INTENT", message };
}

export function mediaMissingObject(
  message = "Uploaded file was not found. Try again.",
): MediaError {
  return { code: "MISSING_OBJECT", message };
}

export function mediaIncompleteBatch(
  message = "Some pages are not ready yet.",
): MediaError {
  return { code: "INCOMPLETE_BATCH", message };
}

export function mediaDuplicatePage(
  message = "Duplicate page number.",
): MediaError {
  return { code: "DUPLICATE_PAGE", message };
}

export function mediaPromotionFailed(
  message = "Could not finalize the upload.",
): MediaError {
  return { code: "PROMOTION_FAILED", message };
}

export function mediaR2Unavailable(
  message = "Media storage is temporarily unavailable.",
): MediaError {
  return { code: "R2_UNAVAILABLE", message };
}

export function mediaCleanupFailed(
  message = "Cleanup could not finish. Try again later.",
): MediaError {
  return { code: "CLEANUP_FAILED", message };
}

export function mediaFinalizationFailed(
  message = "Could not finalize the upload.",
): MediaError {
  return { code: "FINALIZATION_FAILED", message };
}

export function mediaUnexpected(
  message = "Something went wrong. Please try again.",
): MediaError {
  return { code: "UNEXPECTED", message };
}
