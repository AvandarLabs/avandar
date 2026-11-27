import { ClassicTextMetrics } from "../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";
import { getTextRunFromText } from "../../textMetrics/getTextRunFromText";
import { formatStageMetric } from "./formatStageMetric";
import { getCounterRangeCandidates } from "./getCounterRangeCandidates";
import { getGenericStageStyleFromRole } from "./getGenericStageStyleFromRole";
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

type UnitMeasureOptions = {
  unit: string | undefined;
  unitSize: number;
  unitRole: Readonly<ResolvedTypeStyle> | undefined;
  fallbackRole: Readonly<ResolvedTypeStyle> | undefined;
};

type ClassicEnvelopeOptions = {
  from: number;
  to: number;
  precision: number;
  fontSize: number;
  unit: string | undefined;
  unitGap: number;
  unitSize: number;
  unitRole: Readonly<ResolvedTypeStyle> | undefined;
  defaultLineHeight: number;
};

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

function _measureUnit(options: Readonly<UnitMeasureOptions>): {
  width: number;
  height: number;
} {
  const { unit, unitSize, unitRole, fallbackRole } = options;
  if (!unit) {
    return { width: 0, height: 0 };
  }
  const style = getGenericStageStyleFromRole({
    role: unitRole ?? fallbackRole,
    sizePx: unitSize,
    defaultLineHeight: 1.2,
  });
  if (!style) {
    return {
      width: ClassicTextMetrics.stageTextUnits(unit) * unitSize,
      height: unitSize * 1.2,
    };
  }
  return _measureGenericRun({ text: unit, style });
}

function _getClassicEnvelope(
  options: Readonly<ClassicEnvelopeOptions>,
): CounterRangeEnvelope {
  const {
    from,
    to,
    precision,
    fontSize,
    unit,
    unitGap,
    unitSize,
    unitRole,
    defaultLineHeight,
  } = options;
  const startText = formatStageMetric({ value: from, precision });
  const endText = formatStageMetric({ value: to, precision });
  const startWidth = ClassicTextMetrics.stageTextUnits(startText) * fontSize;
  const endWidth = ClassicTextMetrics.stageTextUnits(endText) * fontSize;
  const figureWidth = Math.max(startWidth, endWidth);
  const unitMetrics = _measureUnit({
    unit,
    unitSize,
    unitRole,
    fallbackRole: undefined,
  });
  return {
    width: figureWidth + (unit ? unitMetrics.width + unitGap : 0),
    height: Math.max(fontSize * defaultLineHeight, unitMetrics.height),
    figureWidth,
    unitWidth: unitMetrics.width,
    widestText: endWidth >= startWidth ? endText : startText,
  };
}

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
  const style = getGenericStageStyleFromRole({
    role,
    sizePx: fontSize,
    defaultLineHeight,
  });
  const shared = { from, to, precision, unit, unitGap, unitSize, unitRole };
  if (!role || !style) {
    return _getClassicEnvelope({ ...shared, fontSize, defaultLineHeight });
  }
  return _getGenericEnvelope({ ...shared, style, role });
}
