import { isDefined, prop } from "@avandar/utils";
import { getBoundsFromEdges } from "./getBoundsFromEdges";
import {
  getMeasuredGraphemeFromSegment,
  type MeasuredGrapheme,
} from "./getMeasuredGraphemeFromSegment";
import { getSegmentsFromText, type TextSegment } from "./getSegmentsFromText";
import { getSourceFromStyle } from "./getSourceFromStyle";
import { getUnionFromBounds } from "./getUnionFromBounds";
import { TEXT_METRICS_ALGORITHM_VERSION } from "./textMetrics.constants";
import type {
  Result,
  TextGrapheme,
  TextIssue,
  TextRun,
  TextStyle,
} from "./textMetrics.types";

type RunOptions = {
  text: string;
  style: Readonly<TextStyle>;
  segments: readonly TextSegment[];
};

function _getMaximum({
  measured,
  field,
}: Readonly<{
  measured: readonly MeasuredGrapheme[];
  field: "ascender" | "descender" | "capHeight";
}>): number {
  return Math.max(
    0,
    ...measured.map((entry) => {
      return entry[field];
    }),
  );
}

function _getGeometry(
  graphemes: readonly TextGrapheme[],
): Pick<TextRun, "advance" | "inkBounds" | "bounds"> {
  const last = graphemes.at(-1);
  const advance = last ? last.x + last.advance : 0;
  const inkBounds =
    getUnionFromBounds(graphemes.map(prop("inkBounds")).filter(isDefined)) ??
    undefined;
  return {
    advance,
    inkBounds,
    bounds: getBoundsFromEdges({
      xMin: Math.min(0, advance, inkBounds?.xMin ?? 0),
      xMax: Math.max(0, advance, inkBounds?.xMax ?? 0),
      yMin: inkBounds?.yMin ?? 0,
      yMax: inkBounds?.yMax ?? 0,
      round: true,
    }),
  };
}

function _getRun({
  options,
  measured,
}: Readonly<{
  options: Readonly<RunOptions>;
  measured: readonly MeasuredGrapheme[];
}>): TextRun {
  const { text, style } = options;
  const graphemes = measured.map(({ grapheme }) => {
    return grapheme;
  });
  return {
    originalText: text,
    text: graphemes.map(prop("text")).join(""),
    graphemes,
    fontSize: style.fontSize,
    lineHeight: style.lineHeight,
    tracking: style.tracking,
    figures: style.figures ?? "normal",
    textTransform: style.textTransform ?? "none",
    ..._getGeometry(graphemes),
    ascender: _getMaximum({ measured, field: "ascender" }),
    descender: _getMaximum({ measured, field: "descender" }),
    capHeight: _getMaximum({ measured, field: "capHeight" }),
    source: getSourceFromStyle(style),
    algorithmVersion: TEXT_METRICS_ALGORITHM_VERSION,
  };
}

function _getMeasurements({
  segments,
  style,
}: Readonly<RunOptions>): Result<MeasuredGrapheme[]> {
  const measured: MeasuredGrapheme[] = [];
  const issues: TextIssue[] = [];
  const glyphSegments = segments.flatMap((segment) => {
    return getSegmentsFromText(segment.text).map((glyph) => {
      return { ...segment, text: glyph.text };
    });
  });
  glyphSegments.forEach((segment, index) => {
    const last = measured.at(-1)?.grapheme;
    const x = last ? last.x + last.advance + style.tracking : 0;
    const result = getMeasuredGraphemeFromSegment({
      segment,
      style,
      x,
      hasFollowing: index < glyphSegments.length - 1,
    });
    if (result.ok) {
      measured.push(result.value);
    } else {
      issues.push(
        ...result.issues.map((issue) => {
          return {
            ...issue,
            fontId: style.font.fontId,
            instanceId: style.font.instanceId,
            start: segment.start,
            end: segment.end,
          };
        }),
      );
    }
  });
  return issues.length ? { ok: false, issues } : { ok: true, value: measured };
}

/** Measures mapped graphemes without re-segmenting authored source ranges. */
export function getTextRunFromSegments(
  options: Readonly<RunOptions>,
): Result<TextRun> {
  const measured = _getMeasurements(options);
  if (!measured.ok) {
    return measured;
  }
  const run = _getRun({ options, measured: measured.value });
  if (
    ![
      run.advance,
      run.bounds.width,
      run.bounds.height,
      run.ascender,
      run.descender,
    ].every(Number.isFinite)
  ) {
    return {
      ok: false,
      issues: [{ reason: "invalid-input", field: "geometry" }],
    };
  }
  return { ok: true, value: run };
}
