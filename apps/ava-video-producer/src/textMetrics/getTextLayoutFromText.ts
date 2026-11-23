import { getCachedTextCalculation } from "./getCachedTextCalculation";
import { getIssuesFromLayoutConstraints } from "./getIssuesFromLayoutConstraints";
import { getIssuesFromTextLayout } from "./getIssuesFromTextLayout";
import { getIssuesFromTextStyle } from "./getIssuesFromTextStyle";
import {
  getParagraphsFromText,
  type TextParagraph,
} from "./getParagraphsFromText";
import { getTextLayoutFromLines } from "./getTextLayoutFromLines";
import {
  getWrappedLinesFromParagraph,
  type WrappedTextLine,
} from "./getWrappedLinesFromParagraph";
import { TEXT_METRICS_LIMITS } from "./textMetrics.constants";
import type {
  Result,
  TextIssue,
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

function _getLayout({
  text,
  style,
  constraints,
}: Readonly<LayoutOptions>): Result<TextLayout> {
  const paragraphs = getParagraphsFromText({
    text,
    normalizeWhitespace: constraints.normalizeWhitespace ?? false,
  });
  const countIssues = _getCountIssue(paragraphs);
  if (countIssues.length) {
    return { ok: false, issues: countIssues };
  }
  const wrapped: WrappedTextLine[] = [];
  const issues: TextIssue[] = [];
  paragraphs.forEach((paragraph) => {
    const result = getWrappedLinesFromParagraph({
      paragraph,
      text,
      style,
      constraints,
    });
    if (result.ok) {
      wrapped.push(...result.value);
    } else {
      issues.push(...result.issues);
    }
  });
  if (issues.length) {
    return { ok: false, issues };
  }
  const layout = getTextLayoutFromLines({ text, style, wrapped });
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
