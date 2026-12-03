import { getIssuesFromTextStyle } from "./getIssuesFromTextStyle";
import { getTextLayoutFromText } from "./getTextLayoutFromText";
import { TEXT_METRICS_LIMITS } from "./textMetrics.constants";
import type {
  Result,
  TextIssue,
  TextLayout,
  TextLayoutConstraints,
  TextStyle,
} from "./textMetrics.types";

function _getSizeIssues(sizes: readonly number[]): TextIssue[] {
  if (
    !sizes.length ||
    sizes.length > TEXT_METRICS_LIMITS.sizes ||
    sizes.some((size) => {
      return !Number.isFinite(size) || size <= 0;
    })
  ) {
    return [{ reason: "invalid-input", field: "sizes" }];
  }
  return [];
}

/**
 * Selects the largest passing allowed size, scaling the supplied line height.
 */
export function getFittedTextLayoutFromText({
  text,
  style,
  constraints,
  sizes,
}: Readonly<{
  text: string;
  style: Readonly<TextStyle>;
  constraints: Readonly<TextLayoutConstraints>;
  sizes: readonly number[];
}>): Result<TextLayout> {
  const inputIssues = [
    ...getIssuesFromTextStyle(style),
    ..._getSizeIssues(sizes),
  ];
  if (inputIssues.length) {
    return { ok: false, issues: inputIssues };
  }
  const ordered = [...new Set(sizes)].sort((first, second) => {
    return second - first;
  });
  let chosen: TextLayout | undefined;
  let issues: TextIssue[] = [];
  ordered.some((fontSize) => {
    const result = getTextLayoutFromText({
      text,
      constraints,
      style: {
        ...style,
        fontSize,
        lineHeight: (style.lineHeight * fontSize) / style.fontSize,
      },
    });
    if (result.ok) {
      chosen = result.value;
      return true;
    }
    issues = result.issues;
    return false;
  });
  return chosen ? { ok: true, value: chosen } : { ok: false, issues };
}
