import { TEXT_METRICS_LIMITS } from "./textMetrics.constants";
import type { TextIssue, TextLayoutConstraints } from "./textMetrics.types";

/** Checks finite slot dimensions and bounded integral line counts. */
export function getIssuesFromLayoutConstraints(
  constraints: Readonly<TextLayoutConstraints>,
): TextIssue[] {
  const issues: TextIssue[] = [];
  if (!Number.isFinite(constraints.width) || constraints.width <= 0) {
    issues.push({ reason: "invalid-input", field: "width" });
  }
  if (
    constraints.height !== undefined &&
    (!Number.isFinite(constraints.height) || constraints.height <= 0)
  ) {
    issues.push({ reason: "invalid-input", field: "height" });
  }
  if (
    !Number.isInteger(constraints.maxLines) ||
    constraints.maxLines < 1 ||
    constraints.maxLines > TEXT_METRICS_LIMITS.maxLines
  ) {
    issues.push({
      reason: "invalid-input",
      field: "maxLines",
      available: TEXT_METRICS_LIMITS.maxLines,
      required: constraints.maxLines,
    });
  }
  return issues;
}
