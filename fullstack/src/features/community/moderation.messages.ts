export function moderateCommentSuccessMessage(
  relatedReportsActioned: number,
): string {
  if (relatedReportsActioned > 0) {
    const noun = relatedReportsActioned === 1 ? "report" : "reports";
    return `Comment moderated and ${relatedReportsActioned} related ${noun} resolved.`;
  }
  return "Comment moderated and related reports resolved.";
}

export function resolveReportSuccessMessage(
  action: "start_review" | "dismiss" | "resolve",
  relatedReportsActioned: number,
): string {
  if (action === "resolve" && relatedReportsActioned > 0) {
    const noun = relatedReportsActioned === 1 ? "report" : "reports";
    return `Comment moderated and ${relatedReportsActioned} related ${noun} resolved.`;
  }
  if (action === "dismiss") {
    return "Report dismissed.";
  }
  if (action === "start_review") {
    return "Report marked as reviewing.";
  }
  return "Report updated.";
}
