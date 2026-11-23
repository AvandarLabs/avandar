import { getBoundsFromEdges } from "./getBoundsFromEdges";
import { getCachedTextCalculation } from "./getCachedTextCalculation";
import { getIssuesFromLayoutConstraints } from "./getIssuesFromLayoutConstraints";
import { getIssuesFromTextLayout } from "./getIssuesFromTextLayout";
import { getIssuesFromTextStyle } from "./getIssuesFromTextStyle";
import {
  getParagraphsFromText,
  type TextParagraph,
} from "./getParagraphsFromText";
import { getPreservedTextLayout } from "./getPreservedTextLayout";
import { getTextLayoutFromLines } from "./getTextLayoutFromLines";
import { getUnionFromBounds } from "./getUnionFromBounds";
import {
  getWrappedLinesFromParagraph,
  type WrappedTextLine,
} from "./getWrappedLinesFromParagraph";
import { isFiniteTextBounds } from "./isFiniteTextBounds";
import { TEXT_METRICS_LIMITS } from "./textMetrics.constants";
import type {
  Result,
  TextIssue,
  TextBounds,
  TextLayout,
  TextLayoutConstraints,
  TextStyle,
} from "./textMetrics.types";

type LayoutOptions = {
  text: string;
  style: Readonly<TextStyle>;
  constraints: Readonly<TextLayoutConstraints>;
};

function _getCountIssue(paragraphs: readonly TextParagraph[]): TextIssue[] {
  const count = paragraphs.reduce((total, paragraph) => {
    return total + paragraph.segments.length;
  }, 0);
  if (count > TEXT_METRICS_LIMITS.graphemes) {
    return [
      {
        reason: "limit-exceeded",
        field: "graphemes",
        available: TEXT_METRICS_LIMITS.graphemes,
        required: count,
      },
    ];
  }
  return [];
}

type LayoutState = {
  wrapped: WrappedTextLine[];
  issues: TextIssue[];
  knownLineCount: number;
  knownBounds: TextBounds | null;
};

function _getFiniteMaximum(values: readonly number[]): number {
  return Math.max(0, ...values.filter(Number.isFinite));
}

function _getKnownCandidates(
  state: Readonly<LayoutState>,
  bounds: Readonly<TextBounds> | null,
  lineCount: number,
  lineHeight: number,
): TextBounds[] {
  const offset = state.knownLineCount * lineHeight;
  return [
    ...(state.knownBounds ? [state.knownBounds] : []),
    ...(bounds
      ? [
          getBoundsFromEdges({
            xMin: bounds.xMin,
            xMax: bounds.xMax,
            yMin: bounds.yMin + offset,
            yMax: bounds.yMax + offset,
          }),
        ]
      : []),
    getBoundsFromEdges({
      xMin: 0,
      xMax: 0,
      yMin: 0,
      yMax: (state.knownLineCount + lineCount) * lineHeight,
    }),
  ];
}

function _appendKnownGeometry(
  state: LayoutState,
  bounds: Readonly<TextBounds> | null,
  lineCount: number,
  lineHeight: number,
): void {
  const candidates = _getKnownCandidates(state, bounds, lineCount, lineHeight);
  const finite = candidates.filter(isFiniteTextBounds);
  const combined = getUnionFromBounds(finite);
  state.knownLineCount += lineCount;
  if (
    finite.length !== candidates.length ||
    (combined && !isFiniteTextBounds(combined))
  ) {
    state.issues.push({
      reason: "invalid-input",
      field: "geometry",
      requiredWidth: _getFiniteMaximum(
        candidates.map((candidate) => {
          return candidate.width;
        }),
      ),
      requiredHeight: _getFiniteMaximum([
        lineHeight,
        ...candidates.map((candidate) => {
          return candidate.height;
        }),
      ]),
      requiredLines: state.knownLineCount,
    });
  }
  if (combined && isFiniteTextBounds(combined)) {
    state.knownBounds = combined;
  }
}

function _appendParagraph(
  state: LayoutState,
  paragraph: Readonly<TextParagraph>,
  options: Readonly<LayoutOptions>,
): void {
  const result = getWrappedLinesFromParagraph({ ...options, paragraph });
  if (result.ok) {
    const layout = getTextLayoutFromLines({
      text: options.text,
      style: options.style,
      wrapped: result.value,
    });
    _appendKnownGeometry(
      state,
      layout.bounds,
      layout.lines.length,
      options.style.lineHeight,
    );
    state.wrapped.push(...result.value);
  } else {
    const bounds = getUnionFromBounds(
      result.issues.flatMap((issue) => {
        const known = issue.requiredBounds ?? issue.knownBounds;
        return known ? [known] : [];
      }),
    );
    const count = Math.max(
      1,
      ...result.issues.map((issue) => {
        return issue.requiredLines ?? 0;
      }),
    );
    _appendKnownGeometry(state, bounds, count, options.style.lineHeight);
    state.issues.push(...result.issues);
  }
}

function _getKnownIssues(state: Readonly<LayoutState>): TextIssue[] {
  return state.issues.map((issue) => {
    return {
      ...issue,
      knownBounds: state.knownBounds ?? undefined,
      requiredWidth: Math.max(
        issue.requiredWidth ?? 0,
        state.knownBounds?.width ?? 0,
      ),
      requiredHeight: Math.max(
        issue.requiredHeight ?? 0,
        state.knownBounds?.height ?? 0,
      ),
      requiredLines: state.knownLineCount,
    };
  });
}

function _getLayout({
  text,
  style,
  constraints,
}: Readonly<LayoutOptions>): Result<TextLayout> {
  if (constraints.preserveTokens) {
    return getPreservedTextLayout({ text, style, constraints });
  }
  const paragraphs = getParagraphsFromText({
    textTransform: style.textTransform,
    text,
    normalizeWhitespace: constraints.normalizeWhitespace ?? false,
  });
  const countIssues = _getCountIssue(paragraphs);
  if (countIssues.length) {
    return { ok: false, issues: countIssues };
  }
  const state: LayoutState = {
    wrapped: [],
    issues: [],
    knownLineCount: 0,
    knownBounds: null,
  };
  paragraphs.forEach((paragraph) => {
    _appendParagraph(state, paragraph, { text, style, constraints });
  });
  if (state.issues.length) {
    return { ok: false, issues: _getKnownIssues(state) };
  }
  const layout = getTextLayoutFromLines({
    text,
    style,
    wrapped: state.wrapped,
  });
  const layoutIssues = getIssuesFromTextLayout({ layout, style, constraints });
  return layoutIssues.length
    ? { ok: false, issues: layoutIssues }
    : { ok: true, value: layout };
}

/** Wraps measured text into a deterministic block for preflight and drawing. */
export function getTextLayoutFromText(
  options: Readonly<LayoutOptions>,
): Result<TextLayout> {
  const { text, style, constraints } = options;
  const issues = [
    ...getIssuesFromTextStyle(style),
    ...getIssuesFromLayoutConstraints(constraints),
  ];
  if (text.length > TEXT_METRICS_LIMITS.textLength) {
    issues.push({
      reason: "limit-exceeded",
      field: "textLength",
      available: TEXT_METRICS_LIMITS.textLength,
      required: text.length,
    });
  }
  if (issues.length) {
    return { ok: false, issues };
  }
  return getCachedTextCalculation({
    namespace: "layout",
    input: options,
    calculate: () => {
      return _getLayout(options);
    },
  });
}
