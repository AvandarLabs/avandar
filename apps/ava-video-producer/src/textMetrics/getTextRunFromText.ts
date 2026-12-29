import { getCachedTextCalculation } from "./getCachedTextCalculation";
import { getIssuesFromTextStyle } from "./getIssuesFromTextStyle";
import { getSegmentsFromText } from "./getSegmentsFromText";
import { getTextRunFromSegments } from "./getTextRunFromSegments";
import { TEXT_METRICS_LIMITS } from "./textMetrics.constants";
import type { Result, TextRun, TextStyle } from "./textMetrics.types";

/** Measures NFC Latin runs for text, caret and highlight geometry. */
export function getTextRunFromText(
  options: Readonly<{ text: string; style: Readonly<TextStyle> }>,
): Result<TextRun> {
  const { text, style } = options;
  const issues = getIssuesFromTextStyle(style);
  if (issues.length) {
    return { ok: false, issues };
  }
  if (text.length > TEXT_METRICS_LIMITS.textLength) {
    return {
      ok: false,
      issues: [
        {
          reason: "limit-exceeded",
          field: "textLength",
          available: TEXT_METRICS_LIMITS.textLength,
          required: text.length,
        },
      ],
    };
  }
  return getCachedTextCalculation({
    namespace: "run",
    input: options,
    calculate: () => {
      const segments = getSegmentsFromText(text, style.textTransform);
      return segments.length > TEXT_METRICS_LIMITS.graphemes
        ? {
            ok: false,
            issues: [
              {
                reason: "limit-exceeded",
                field: "graphemes",
                available: TEXT_METRICS_LIMITS.graphemes,
                required: segments.length,
              },
            ],
          }
        : getTextRunFromSegments({ text, style, segments });
    },
  });
}
