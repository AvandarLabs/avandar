import { isDefined } from "@avandar/utils";
import { TEXT_METRICS_LIMITS } from "./textMetrics.constants";
import type { TextIssue, TextLayoutConstraints } from "./textMetrics.types";

/** Checks finite slot dimensions and bounded integral line counts. */
export function getIssuesFromLayoutConstraints(
  constraints: Readonly<TextLayoutConstraints>,
): TextIssue[] {
  const candidates: Array<TextIssue | undefined> = [
    !Number.isFinite(constraints.width) || constraints.width <= 0
      ? { reason: "invalid-input", field: "width" }
      : undefined,
    constraints.height !== undefined &&
    (!Number.isFinite(constraints.height) || constraints.height <= 0)
      ? { reason: "invalid-input", field: "height" }
      : undefined,
    !Number.isInteger(constraints.maxLines) ||
    constraints.maxLines < 1 ||
    constraints.maxLines > TEXT_METRICS_LIMITS.maxLines
      ? {
          reason: "invalid-input",
          field: "maxLines",
          available: TEXT_METRICS_LIMITS.maxLines,
          required: constraints.maxLines,
        }
      : undefined,
  ];
  return candidates.filter(isDefined);
}
