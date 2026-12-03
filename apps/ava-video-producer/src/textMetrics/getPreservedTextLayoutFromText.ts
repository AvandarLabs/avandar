import { propNotEq } from "@avandar/utils";
import { getIssuesFromTextLayout } from "./getIssuesFromTextLayout";
import { getPreservedTokenLinesFromTokens } from "./getPreservedTokenLinesFromTokens";
import { getPreservedTokensFromSegments } from "./getPreservedTokensFromSegments";
import { getSegmentsFromText } from "./getSegmentsFromText";
import { getTextLayoutFromLines } from "./getTextLayoutFromLines";
import { getTextRunFromSegments } from "./getTextRunFromSegments";
import { TEXT_METRICS_LIMITS } from "./textMetrics.constants";
import type { TextSegment } from "./getSegmentsFromText";
import type {
  Result,
  TextIssue,
  TextLayout,
  TextLayoutConstraints,
  TextStyle,
} from "./textMetrics.types";

type Options = Readonly<{
  text: string;
  style: Readonly<TextStyle>;
  constraints: Readonly<TextLayoutConstraints>;
}>;

function _getWidth(
  segments: readonly TextSegment[],
  { text, style }: Options,
): Result<number> {
  const run = getTextRunFromSegments({ text, style, segments });
  return run.ok ? { ok: true, value: run.value.bounds.width } : run;
}

function _getLine(segments: readonly TextSegment[], options: Options) {
  const run = getTextRunFromSegments({ ...options, segments });
  const end = segments.reduce((last, { text }, index) => {
    return /^\s+$/u.test(text) ? last : index;
  }, -1);
  const trimmed = _getWidth(segments.slice(0, end + 1), options);
  if (!run.ok) {
    return run;
  }
  if (!trimmed.ok) {
    return trimmed;
  }
  return trimmed.value > options.constraints.width
    ? {
        ok: false as const,
        issues: [
          {
            reason: "word-overflow" as const,
            start: segments[0]?.start,
            end: segments.at(-1)?.end,
            available: options.constraints.width,
            required: trimmed.value,
            requiredWidth: trimmed.value,
          },
        ],
      }
    : {
        ok: true as const,
        value: {
          run: run.value,
          start: segments[0]?.start ?? 0,
          end: segments.at(-1)?.end ?? 0,
        },
      };
}

function _getCountIssues(segments: readonly TextSegment[]): TextIssue[] {
  return segments.length > TEXT_METRICS_LIMITS.graphemes
    ? [
        {
          reason: "limit-exceeded",
          field: "graphemes",
          available: TEXT_METRICS_LIMITS.graphemes,
          required: segments.length,
        },
      ]
    : [];
}

function _getCheckedLayout(
  layout: TextLayout,
  { style, constraints }: Options,
): Result<TextLayout> {
  // Trailing whitespace does not spend this wrapping budget. The complete
  // anchored advance still participates in the caller's authored paint bounds.
  const issues = getIssuesFromTextLayout({ layout, style, constraints }).filter(
    propNotEq("reason", "word-overflow"),
  );
  return issues.length ? { ok: false, issues } : { ok: true, value: layout };
}

/** Measures literal-spacing labels with the same mapped runs used by paint. */
export function getPreservedTextLayoutFromText(
  options: Options,
): Result<TextLayout> {
  const { text, style, constraints } = options;
  const segments = getSegmentsFromText(text, style.textTransform);
  const countIssues = _getCountIssues(segments);
  if (countIssues.length) {
    return { ok: false, issues: countIssues };
  }
  const wrapped = getPreservedTokenLinesFromTokens({
    tokens: getPreservedTokensFromSegments(segments),
    width: constraints.width,
    measure: (parts) => {
      return _getWidth(parts, options);
    },
  });
  if (!wrapped.ok) {
    return wrapped;
  }
  const measured = (text ? wrapped.value : []).map((parts) => {
    return _getLine(parts, options);
  });
  const issues = measured.flatMap((line) => {
    return line.ok ? [] : line.issues;
  });
  return issues.length
    ? { ok: false, issues }
    : _getCheckedLayout(
        getTextLayoutFromLines({
          text,
          style,
          fixedBaselines: true,
          wrapped: measured.flatMap((line) => {
            return line.ok ? [line.value] : [];
          }),
        }),
        options,
      );
}
