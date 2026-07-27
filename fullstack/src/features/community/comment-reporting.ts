/**
 * Map batched own-report rows onto visible comment IDs.
 * Exported for unit tests (no N+1 per comment).
 */
export function applyOwnOpenReports(
  commentIds: readonly string[],
  openReportCommentIds: readonly string[],
): Map<string, boolean> {
  const reported = new Set(openReportCommentIds);
  const result = new Map<string, boolean>();
  for (const id of commentIds) {
    result.set(id, reported.has(id));
  }
  return result;
}
