/**
 * Safe catalogue domain errors for admin server functions.
 * Never include SQLSTATE, table names, or stack traces in messages.
 */

export type CatalogueErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "DUPLICATE_SLUG"
  | "DUPLICATE_CHAPTER"
  | "INVALID_GENRE"
  | "GENRE_IN_USE"
  | "MEDIA_BLOCKS_DELETION"
  | "CONFIRMATION_MISMATCH"
  | "PARENT_NOT_PUBLISHED"
  | "UNEXPECTED";

export class CatalogueError extends Error {
  readonly code: CatalogueErrorCode;
  readonly httpStatus: 400 | 401 | 403 | 404 | 409 | 500;
  readonly field?: string;

  constructor(
    code: CatalogueErrorCode,
    message: string,
    httpStatus: 400 | 401 | 403 | 404 | 409 | 500,
    field?: string,
  ) {
    super(message);
    this.name = "CatalogueError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.field = field;
  }
}

export function isCatalogueError(error: unknown): error is CatalogueError {
  return error instanceof CatalogueError;
}

export function catalogueUnauthorized(
  message = "You must be signed in to continue.",
): CatalogueError {
  return new CatalogueError("UNAUTHORIZED", message, 401);
}

export function catalogueForbidden(
  message = "You do not have permission to continue.",
): CatalogueError {
  return new CatalogueError("FORBIDDEN", message, 403);
}

export function catalogueNotFound(
  message = "The requested record was not found.",
): CatalogueError {
  return new CatalogueError("NOT_FOUND", message, 404);
}

export function catalogueValidation(
  message: string,
  field?: string,
): CatalogueError {
  return new CatalogueError("VALIDATION", message, 400, field);
}

export function duplicateSlugError(): CatalogueError {
  return new CatalogueError(
    "DUPLICATE_SLUG",
    "A manga with this slug already exists.",
    409,
    "slug",
  );
}

export function duplicateChapterError(): CatalogueError {
  return new CatalogueError(
    "DUPLICATE_CHAPTER",
    "A chapter with this number already exists for that manga.",
    409,
    "chapterNumber",
  );
}

export function invalidGenreError(): CatalogueError {
  return new CatalogueError(
    "INVALID_GENRE",
    "One or more selected genres are invalid.",
    400,
    "genreIds",
  );
}

export function genreInUseError(): CatalogueError {
  return new CatalogueError(
    "GENRE_IN_USE",
    "This genre is used by manga and cannot be deleted.",
    409,
  );
}

export function mangaMediaBlocksDeletionError(): CatalogueError {
  return new CatalogueError(
    "MEDIA_BLOCKS_DELETION",
    "This manga has media records and cannot be deleted until media cleanup is available.",
    409,
  );
}

export function chapterMediaBlocksDeletionError(): CatalogueError {
  return new CatalogueError(
    "MEDIA_BLOCKS_DELETION",
    "This chapter has page records and cannot be deleted until media cleanup is available.",
    409,
  );
}

export function confirmationMismatchError(): CatalogueError {
  return new CatalogueError(
    "CONFIRMATION_MISMATCH",
    "The confirmation title does not match.",
    400,
    "confirmationTitle",
  );
}

export function parentNotPublishedError(): CatalogueError {
  return new CatalogueError(
    "PARENT_NOT_PUBLISHED",
    "Publish the parent manga before publishing this chapter.",
    400,
    "publicationStatus",
  );
}

export function catalogueUnexpected(
  message = "Something went wrong. Please try again.",
): CatalogueError {
  return new CatalogueError("UNEXPECTED", message, 500);
}

/** Serializable result shape for server functions. */
export type CatalogueResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: {
        code: CatalogueErrorCode;
        message: string;
        field?: string;
      };
    };

export function catalogueOk<T>(data: T): CatalogueResult<T> {
  return { ok: true, data };
}

export function catalogueFail(error: CatalogueError): CatalogueResult<never> {
  return {
    ok: false,
    error: {
      code: error.code,
      message: error.message,
      ...(error.field ? { field: error.field } : {}),
    },
  };
}

export function toCatalogueResult<T>(
  error: unknown,
): CatalogueResult<T> | null {
  if (isCatalogueError(error)) {
    return catalogueFail(error);
  }
  return null;
}
