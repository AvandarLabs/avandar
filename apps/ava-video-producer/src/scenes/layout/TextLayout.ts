import { prop } from "@avandar/utils";
import { ClassicTextMetrics } from "../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";
import { getTextLayoutFromText } from "../../textMetrics/getTextLayoutFromText";
import { getTextRunFromText } from "../../textMetrics/getTextRunFromText";
import { TEXT_METRICS_LIMITS } from "../../textMetrics/textMetrics.constants";
import { fitCounterRange } from "./fitCounterRange";
import {
  fitGenericTextLines,
  type FittedTextLines,
} from "./fitGenericTextLines";
import {
  fitMetricStack,
  type FitMetricContentOptions,
  type MetricContentFit,
} from "./fitMetricStack";
import { formatStageMetric } from "./formatStageMetric";
import { getCounterRangeEnvelope } from "./getCounterRangeEnvelope";
import { getGenericStageStyleFromRole } from "./getGenericStageStyleFromRole";
import type { TextRun } from "../../textMetrics/textMetrics.types";
import type { ResolvedTypeStyle } from "../../videoTheme/videoTheme.types";

/** Vertical centering mode for a measured text run inside a box or pill. */
export type StageBaselineMode = "cap-centered" | "ink-centered" | "line-box";

type WrapTextOptions = {
  text: string;
  maxWidth: number;
  fontSize: number;
  role?: Readonly<ResolvedTypeStyle>;
  defaultLineHeight?: number;
  fixedTrackingPx?: number;
};

type FitTextLinesParameters = {
  lines: string[];
  width: number;
  height: number;
  requested?: number;
  minimum?: number;
  role?: Readonly<ResolvedTypeStyle>;
  defaultLineHeight?: number;
  fixedTrackingPx?: number;
};

type MeasureTextOptions = {
  text: string;
  fontSize: number;
  role?: Readonly<ResolvedTypeStyle>;
  defaultLineHeight?: number;
  fixedTrackingPx?: number;
  classicScale?: number;
};

function _textUnits(text: string): number {
  return ClassicTextMetrics.stageTextUnits(text);
}

function _wrapText(options: Readonly<WrapTextOptions>): string[] {
  const style = getGenericStageStyleFromRole({
    role: options.role,
    sizePx: options.fontSize,
    defaultLineHeight: options.defaultLineHeight ?? 1.22,
    fixedTrackingPx: options.fixedTrackingPx,
  });
  if (!style) {
    return ClassicTextMetrics.wrapStageText(options);
  }
  const normalized = options.text.trim().replace(/\s+/gu, " ");
  if (!normalized) {
    return [];
  }
  const measured = getTextLayoutFromText({
    text: normalized,
    style,
    constraints: {
      width: options.maxWidth,
      maxLines: TEXT_METRICS_LIMITS.maxLines,
      normalizeWhitespace: false,
      breakLongWords: false,
    },
  });
  if (!measured.ok) {
    const issue = measured.issues[0];
    throw new Error(
      `Stage text cannot wrap (${issue?.reason ?? "word-overflow"}: ${issue?.word ?? options.text})`,
    );
  }
  return measured.value.lines.map(prop("text"));
}

function _measureTextRun({
  text,
  fontSize,
  role,
  defaultLineHeight = 1.22,
  fixedTrackingPx,
}: Readonly<Omit<MeasureTextOptions, "classicScale">>): TextRun | undefined {
  const style = getGenericStageStyleFromRole({
    role,
    sizePx: fontSize,
    defaultLineHeight,
    fixedTrackingPx,
  });
  if (!style) {
    return undefined;
  }
  const measured = getTextRunFromText({ text, style });
  if (!measured.ok) {
    throw new Error(
      `Stage text cannot be measured (${measured.issues[0]?.reason ?? "invalid-input"})`,
    );
  }
  return measured.value;
}

function _measureTextWidth({
  text,
  fontSize,
  role,
  defaultLineHeight = 1.22,
  fixedTrackingPx,
  classicScale = 1,
}: Readonly<MeasureTextOptions>): number {
  const run = _measureTextRun({
    text,
    fontSize,
    role,
    defaultLineHeight,
    fixedTrackingPx,
  });
  return run ? run.bounds.width : _textUnits(text) * fontSize * classicScale;
}

function _getBaselineOffset({
  run,
  mode,
}: Readonly<{ run: Readonly<TextRun>; mode: StageBaselineMode }>): number {
  if (mode === "cap-centered") {
    return run.capHeight / 2;
  }
  if (mode === "ink-centered") {
    return run.inkBounds
      ? -(run.inkBounds.yMin + run.inkBounds.yMax) / 2
      : (run.ascender - run.descender) / 2;
  }
  return (run.lineHeight - run.ascender - run.descender) / 2 + run.ascender;
}

function _fitTextLines({
  lines,
  width,
  height,
  requested = 92,
  minimum = 40,
  role,
  defaultLineHeight = 1.22,
  fixedTrackingPx,
}: Readonly<FitTextLinesParameters>): FittedTextLines {
  const style = getGenericStageStyleFromRole({
    role,
    sizePx: requested,
    defaultLineHeight,
    fixedTrackingPx,
  });
  if (!style || !role) {
    return ClassicTextMetrics.fitStageTextLines({
      lines,
      width,
      height,
      requested,
      minimum,
    });
  }
  return fitGenericTextLines({
    lines,
    width,
    height,
    requested,
    minimum,
    role,
    defaultLineHeight,
    fixedTrackingPx,
  });
}

function _fitMetricContent(
  options: Readonly<FitMetricContentOptions>,
): MetricContentFit {
  return fitMetricStack({ ...options, fitLines: _fitTextLines });
}

export type { FittedTextLines } from "./fitGenericTextLines";
export type { MetricContentFit, MetricTextRoles } from "./fitMetricStack";
export type { CounterRangeEnvelope } from "./getCounterRangeEnvelope";

/** Fits metric, counter, pill, and paragraph text within scene bounds. */
export const TextLayout = {
  /** Formats a finite metric with fixed precision for scene labels. */
  formatMetric: formatStageMetric,
  /** Conservative classic width estimate, preserved for compatibility. */
  textUnits: _textUnits,
  /** Wraps text into measured or classic estimated-width lines. */
  wrapText: _wrapText,
  /** Measures a curated stage text run, or undefined for Classic roles. */
  measureTextRun: _measureTextRun,
  /** Measures exact curated run width or delegates to classic units. */
  measureTextWidth: _measureTextWidth,
  /** Computes baseline offset for cap, ink, or line-box centering. */
  getBaselineOffset: _getBaselineOffset,
  /** Returns wrapped lines and a font size that fit the scene text box. */
  fitTextLines: _fitTextLines,
  /** Computes worst-case counter width and height across a range. */
  getCounterRangeEnvelope,
  /** Picks the largest readable integer font size for a counter range. */
  fitCounterRange,
  /** Fits the metric stack once, including its full counter range. */
  fitMetricContent: _fitMetricContent,
};
