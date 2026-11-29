import { getIssuesFromTextStyle } from "../getIssuesFromTextStyle";
import { getTextBoundsFromRun } from "../getTextBoundsFromRun";
import { getTextRunFromSegments } from "../getTextRunFromSegments";
import { getUnionFromBounds } from "../getUnionFromBounds";
import { TEXT_METRICS_LIMITS } from "../textMetrics.constants";
import { getLiteralSegmentsFromText } from "./getLiteralSegmentsFromText";
import { getLiteralUnderlinesFromRun } from "./getLiteralUnderlinesFromRun";
import type {
  Result,
  TextIssue,
  TextRun,
  TextStyle,
} from "../textMetrics.types";

function _getLimitIssue(
  field: "textLength" | "graphemes",
  required: number,
): TextIssue[] {
  return required > TEXT_METRICS_LIMITS[field]
    ? [
        {
          reason: "limit-exceeded",
          field,
          required,
          available: TEXT_METRICS_LIMITS[field],
        },
      ]
    : [];
}
/**
 * Measures the actual single-line marker display with raw source identity.
 * Literal data preserves case, while figures, tracking, exact source faces,
 * shaping controls and coverage remain the normal measured style contract.
 * Underline rectangles join the glyph ink before any authored bounds checks.
 * This bounded calculation has no private cache or width approximation.
 */
export function getLiteralTextRunFromText({
  text,
  style,
}: Readonly<{
  text: string;
  style: Readonly<TextStyle>;
}>): Result<TextRun> {
  const literalStyle = { ...style, textTransform: "none" as const };
  const inputIssues = [
    ...getIssuesFromTextStyle(literalStyle),
    ..._getLimitIssue("textLength", text.length),
  ];
  if (inputIssues.length) {
    return { ok: false, issues: inputIssues };
  }
  const segments = getLiteralSegmentsFromText(text);
  const glyphCount = segments.reduce((count, segment) => {
    return count + Array.from(segment.text).length;
  }, 0);
  const limitIssues = _getLimitIssue("graphemes", glyphCount);
  if (limitIssues.length) {
    return { ok: false, issues: limitIssues };
  }
  const result = getTextRunFromSegments({
    text,
    style: literalStyle,
    segments,
  });
  if (!result.ok) {
    return result;
  }
  const underlines = getLiteralUnderlinesFromRun(result.value);
  if (!underlines.ok) {
    return underlines;
  }
  const inkBounds = getUnionFromBounds([
    ...(result.value.inkBounds ? [result.value.inkBounds] : []),
    ...underlines.value.map(({ bounds }) => {
      return bounds;
    }),
  ]);
  const run = { ...result.value, inkBounds };
  return {
    ok: true,
    value: {
      ...run,
      bounds: getTextBoundsFromRun({ run, anchor: "start", baseline: 0 }),
    },
  };
}
