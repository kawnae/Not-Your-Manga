/**
 * Reuse CommentError shape for admin moderation results.
 */
export {
  CommentError as ModerationError,
  commentFail as moderationFail,
  commentForbidden as moderationForbidden,
  commentNotFound as moderationNotFound,
  commentOk as moderationOk,
  commentRateLimited as moderationRateLimited,
  commentUnauthorized as moderationUnauthorized,
  commentUnexpected as moderationUnexpected,
  commentUnavailable as moderationUnavailable,
  commentValidation as moderationValidation,
  isCommentError as isModerationError,
  type CommentErrorCode as ModerationErrorCode,
  type CommentResult as ModerationResult,
} from "./comment.errors.ts";
