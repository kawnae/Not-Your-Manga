/**
 * Safe community/comment domain errors for server functions.
 * Never include SQLSTATE, table names, or stack traces in messages.
 */

export type CommentErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "RATE_LIMITED"
  | "SUSPENDED"
  | "BANNED"
  | "UNAVAILABLE"
  | "UNEXPECTED";

export class CommentError extends Error {
  readonly code: CommentErrorCode;
  readonly httpStatus: 400 | 401 | 403 | 404 | 429 | 500;
  readonly field?: string;

  constructor(
    code: CommentErrorCode,
    message: string,
    httpStatus: 400 | 401 | 403 | 404 | 429 | 500,
    field?: string,
  ) {
    super(message);
    this.name = "CommentError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.field = field;
  }
}

export function isCommentError(error: unknown): error is CommentError {
  return error instanceof CommentError;
}

export function commentUnauthorized(
  message = "You must be signed in to continue.",
): CommentError {
  return new CommentError("UNAUTHORIZED", message, 401);
}

export function commentForbidden(
  message = "You do not have permission to continue.",
): CommentError {
  return new CommentError("FORBIDDEN", message, 403);
}

export function commentNotFound(
  message = "That comment is unavailable.",
): CommentError {
  return new CommentError("NOT_FOUND", message, 404);
}

export function commentValidation(
  message: string,
  field?: string,
): CommentError {
  return new CommentError("VALIDATION", message, 400, field);
}

export function commentRateLimited(
  message = "Too many attempts. Please wait a moment and try again.",
): CommentError {
  return new CommentError("RATE_LIMITED", message, 429);
}

export function commentSuspended(
  message = "Your community access is temporarily suspended.",
): CommentError {
  return new CommentError("SUSPENDED", message, 403);
}

export function commentBanned(
  message = "Your account cannot use community features.",
): CommentError {
  return new CommentError("BANNED", message, 403);
}

export function commentUnavailable(
  message = "This action is unavailable right now. Please try again.",
): CommentError {
  return new CommentError("UNAVAILABLE", message, 404);
}

export function commentUnexpected(
  message = "Something went wrong. Please try again.",
): CommentError {
  return new CommentError("UNEXPECTED", message, 500);
}

export type CommentResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: {
        code: CommentErrorCode;
        message: string;
        field?: string;
      };
    };

export function commentOk<T>(data: T): CommentResult<T> {
  return { ok: true, data };
}

export function commentFail(error: CommentError): CommentResult<never> {
  return {
    ok: false,
    error: {
      code: error.code,
      message: error.message,
      ...(error.field ? { field: error.field } : {}),
    },
  };
}
