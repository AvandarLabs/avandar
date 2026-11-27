import { ClassicTextMetrics } from "../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";
import { getTextRunFromText } from "../../textMetrics/getTextRunFromText";
import { getTextStyleFromTypeStyle } from "../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import {
  formatStageMetric,
  getCounterRangeCandidates,
} from "./counterRangeCandidates";
import { SceneGeometry } from "./SceneGeometry";
import type { TextStyle } from "../../textMetrics/textMetrics.types";
import type { ResolvedTypeStyle } from "../../videoTheme/videoTheme.types";

/** Inputs for sizing a formatted numeric counter across its full range. */
export type CounterRangeEnvelopeOptions = {
  from: number;
  to: number;
  precision?: number;
  fontSize: number;
  role?: Readonly<ResolvedTypeStyle>;
  unit?: string;
  unitGap?: number;
  unitSize?: number;
  unitRole?: Readonly<ResolvedTypeStyle>;
  defaultLineHeight?: number;
};

/** Worst-case width, height, and winning sample across a counter range. */
export type CounterRangeEnvelope = {
  width: number;
  height: number;
  figureWidth: number;
  unitWidth: number;
  widestText: string;
};

/** Inputs for choosing the largest readable font size for a counter range. */
export type FitCounterRangeOptions = Omit<
  CounterRangeEnvelopeOptions,
  "fontSize"
> & {
  width: number;
  maxFontSize: number;
  minFontSize: number;
};

function _measureGenericRun({
  text,
  style,
}: Readonly<{
  text: string;
  style: Readonly<TextStyle>;
}>): { width: number; height: number } {
  const run = getTextRunFromText({ text, style });
  if (!run.ok) {
    throw new Error(
      `Stage text cannot be measured (${run.issues[0]?.reason ?? "invalid-input"})`,
    );
  }
  return {
    width: run.value.bounds.width,
    height: Math.max(style.lineHeight, run.value.bounds.height),
  };
}

function _measureUnit({
  unit,
  unitSize,
  unitRole,
  fallbackRole,
}: Readonly<{
  unit: string | undefined;
  unitSize: number;
  unitRole: Readonly<ResolvedTypeStyle> | undefined;
  fallbackRole: Readonly<ResolvedTypeStyle>;
}>): { width: number; height: number } {
  if (!unit) {
    return { width: 0, height: 0 };
  }
  const resolved = getTextStyleFromTypeStyle({
    role: unitRole ?? fallbackRole,
    sizePx: unitSize,
    defaultLineHeight: 1.2,
  });
  if (!resolved.ok) {
    throw new Error(
      `Unsupported counter unit role (${resolved.issues[0]?.reason ?? "invalid-input"})`,
    );
  }
  if (resolved.value.profile === "classic") {
    return {
      width: ClassicTextMetrics.stageTextUnits(unit) * unitSize,
      height: unitSize * 1.2,
    };
  }
  return _measureGenericRun({ text: unit, style: resolved.value });
}

function _getClassicEnvelope({
  from,
  to,
  precision,
  fontSize,
  unit,
  unitGap,
  unitSize,
  defaultLineHeight,
}: Readonly<{
  from: number;
  to: number;
  precision: number;
  fontSize: number;
  unit: string | undefined;
  unitGap: number;
  unitSize: number;
  defaultLineHeight: number;
}>): CounterRangeEnvelope {
  const startText = formatStageMetric({ value: from, precision });
  const endText = formatStageMetric({ value: to, precision });
  const startWidth = ClassicTextMetrics.stageTextUnits(startText) * fontSize;
  const endWidth = ClassicTextMetrics.stageTextUnits(endText) * fontSize;
  const figureWidth = Math.max(startWidth, endWidth);
  const unitWidth = unit
    ? ClassicTextMetrics.stageTextUnits(unit) * unitSize
    : 0;
  return {
    width: figureWidth + (unit ? unitWidth + unitGap : 0),
    height: Math.max(fontSize * defaultLineHeight, unit ? unitSize * 1.2 : 0),
    figureWidth,
    unitWidth,
    widestText: endWidth >= startWidth ? endText : startText,
  };
}

function _resolveGenericCounterStyle({
  role,
  fontSize,
  defaultLineHeight,
}: Readonly<{
  role: Readonly<ResolvedTypeStyle> | undefined;
  fontSize: number;
  defaultLineHeight: number;
}>): TextStyle | undefined {
  if (!role) {
    return undefined;
  }
  const resolved = getTextStyleFromTypeStyle({
    role,
    sizePx: fontSize,
    defaultLineHeight,
  });
  if (!resolved.ok) {
    throw new Error(
      `Unsupported counter role (${resolved.issues[0]?.reason ?? "invalid-input"})`,
    );
  }
  return resolved.value.profile === "generic" ? resolved.value : undefined;
}

type GenericEnvelopeOptions = {
  from: number;
  to: number;
  precision: number;
  style: Readonly<TextStyle>;
  role: Readonly<ResolvedTypeStyle>;
  unit: string | undefined;
  unitGap: number;
  unitSize: number;
  unitRole: Readonly<ResolvedTypeStyle> | undefined;
};

function _getGenericEnvelope(
  options: Readonly<GenericEnvelopeOptions>,
): CounterRangeEnvelope {
  const {
    from,
    to,
    precision,
    style,
    role,
    unit,
    unitGap,
    unitSize,
    unitRole,
  } = options;
  const candidates = getCounterRangeCandidates({ from, to, precision, style });
  let figureWidth = 0;
  let figureHeight = style.lineHeight;
  let widestText = candidates[0] ?? "0";
  candidates.forEach((text) => {
    const measured = _measureGenericRun({ text, style });
    if (measured.width > figureWidth) {
      figureWidth = measured.width;
      widestText = text;
    }
    figureHeight = Math.max(figureHeight, measured.height);
  });
  const unitMetrics = _measureUnit({
    unit,
    unitSize,
    unitRole,
    fallbackRole: role,
  });
  return {
    width: figureWidth + (unit ? unitMetrics.width + unitGap : 0),
    height: Math.max(figureHeight, unitMetrics.height),
    figureWidth,
    unitWidth: unitMetrics.width,
    widestText,
  };
}

/**
 * Computes the worst-case formatted width and height across a counter's full
 * range, covering signs, separators, decimal precision, units, and widest
 * proportional intermediate digits without enumerating animation frames.
 */
export function getCounterRangeEnvelope(
  options: Readonly<CounterRangeEnvelopeOptions>,
): CounterRangeEnvelope {
  const { from, to, fontSize, role, unit, unitRole } = options;
  const precision = options.precision ?? 0;
  const unitGap = options.unitGap ?? 0;
  const unitSize = options.unitSize ?? fontSize;
  const defaultLineHeight = options.defaultLineHeight ?? 1.05;
  SceneGeometry.assertFinite({ value: from, name: "counter from" });
  SceneGeometry.assertFinite({ value: to, name: "counter to" });
  SceneGeometry.assertFinite({ value: fontSize, name: "counter fontSize" });
  const style = _resolveGenericCounterStyle({
    role,
    fontSize,
    defaultLineHeight,
  });
  const shared = { from, to, precision, unit, unitGap, unitSize };
  if (!role || !style) {
    return _getClassicEnvelope({ ...shared, fontSize, defaultLineHeight });
  }
  return _getGenericEnvelope({ ...shared, style, role, unitRole });
}

/**
 * Selects the largest integer font size in `[minFontSize, maxFontSize]` where
 * the counter's full formatted range fits within `width`, or undefined.
 */
export function fitCounterRange({
  width,
  maxFontSize,
  minFontSize,
  ...options
}: Readonly<FitCounterRangeOptions>):
  | (CounterRangeEnvelope & { fontSize: number })
  | undefined {
  SceneGeometry.assertFinite({ value: width, name: "counter width" });
  const top = Math.floor(maxFontSize);
  const bottom = Math.ceil(minFontSize);
  for (let fontSize = top; fontSize >= bottom; fontSize -= 1) {
    const envelope = getCounterRangeEnvelope({ ...options, fontSize });
    if (envelope.width <= width) {
      return { ...envelope, fontSize };
    }
  }
  return undefined;
}
