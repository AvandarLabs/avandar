import { ClassicTextMetrics } from "../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";
import { getTextStyleFromTypeStyle } from "../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { formatStageMetric } from "./counterRangeCandidates";
import { fitCounterRange } from "./getCounterRangeEnvelope";
import { SceneGeometry } from "./SceneGeometry";
import type { ResolvedTypeStyle } from "../../videoTheme/videoTheme.types";
import type { MetricSceneProps } from "../scenes.types";
import type { FittedTextLines } from "./fitStageTextLines";

/** Optional stage roles passed into `TextLayout.fitMetricContent`. */
export type MetricTextRoles = Readonly<{
  figure?: Readonly<ResolvedTypeStyle>;
  label?: Readonly<ResolvedTypeStyle>;
  unit?: Readonly<ResolvedTypeStyle>;
  detail?: Readonly<ResolvedTypeStyle>;
}>;

/** The metric stack's fitted copy, type sizes, spacing and heights. */
export type MetricContentFit = {
  label: FittedTextLines;
  detail: FittedTextLines | undefined;
  numberSize: number;
  numberHeight: number;
  unitSize: number;
  paddingX: number;
  paddingY: number;
  numberGap: number;
  unitGap: number;
  contentHeight: number;
  requiredHeight: number;
};

/** Inputs for fitting a metric stack including counter range and copy. */
export type FitMetricContentOptions = Pick<
  MetricSceneProps,
  "label" | "value" | "from" | "unit" | "precision" | "detail"
> & {
  width: number;
  height: number;
  roles?: MetricTextRoles;
};

type FitLinesCallback = (
  options: Readonly<{
    lines: string[];
    width: number;
    height: number;
    requested: number;
    minimum: number;
    role?: Readonly<ResolvedTypeStyle>;
    defaultLineHeight: number;
  }>,
) => FittedTextLines;

type MetricStepOptions = {
  step: number;
  contentWidth: number;
  numberWidth: number;
  paddingX: number;
  height: number;
  from: number;
  value: number;
  precision: number;
  label: string;
  detail?: string;
  unit?: string;
  roles?: MetricTextRoles;
  fitLines: FitLinesCallback;
};

type MetricSizes = Pick<
  MetricContentFit,
  | "paddingY"
  | "numberGap"
  | "unitGap"
  | "unitSize"
  | "numberSize"
  | "numberHeight"
>;

function _isCuratedRole(
  role: Readonly<ResolvedTypeStyle> | undefined,
  sizePx: number,
  defaultLineHeight: number,
): boolean {
  if (!role) {
    return false;
  }
  const resolved = getTextStyleFromTypeStyle({
    role,
    sizePx,
    defaultLineHeight,
  });
  return resolved.ok && resolved.value.profile === "generic";
}

function _chooseStep(large: number, small: number, step: number): number {
  return Math.round(large + ((small - large) * step) / 24);
}

type StepMetricInputs = Pick<
  MetricStepOptions,
  | "step"
  | "contentWidth"
  | "numberWidth"
  | "from"
  | "value"
  | "precision"
  | "unit"
  | "roles"
>;

function _getClassicMetricSizes(
  options: Readonly<{
    contentWidth: number;
    numberWidth: number;
    unit: string | undefined;
    unitGap: number;
    unitSize: number;
    maxNumberSize: number;
  }>,
): { numberSize: number; numberHeight: number } | undefined {
  const { contentWidth, numberWidth, unit, unitGap, unitSize, maxNumberSize } =
    options;
  const unitReserve = unit
    ? ClassicTextMetrics.stageTextUnits(unit) * unitSize + unitGap
    : 0;
  const numberSize = Math.min(
    maxNumberSize,
    Math.floor((contentWidth - unitReserve) / numberWidth),
  );
  if (numberSize < 48) {
    return undefined;
  }
  const numberHeight = Math.max(numberSize * 1.05, unit ? unitSize * 1.2 : 0);
  return { numberSize, numberHeight };
}

function _getCuratedMetricSizes(
  options: Readonly<
    Pick<
      StepMetricInputs,
      "contentWidth" | "from" | "value" | "precision" | "unit" | "roles"
    > & { unitGap: number; unitSize: number; maxNumberSize: number }
  >,
): { numberSize: number; numberHeight: number } | undefined {
  const fitted = fitCounterRange({
    from: options.from,
    to: options.value,
    precision: options.precision,
    width: options.contentWidth,
    maxFontSize: options.maxNumberSize,
    minFontSize: 48,
    role: options.roles?.figure,
    unit: options.unit,
    unitGap: options.unitGap,
    unitSize: options.unitSize,
    unitRole: options.roles?.unit,
    defaultLineHeight: 1.05,
  });
  return fitted
    ? { numberSize: fitted.fontSize, numberHeight: fitted.height }
    : undefined;
}

function _getMetricSizesFromStep(
  options: Readonly<StepMetricInputs>,
): MetricSizes | undefined {
  const { step, contentWidth, numberWidth, unit, roles } = options;
  const paddingY = _chooseStep(50, 20, step);
  const numberGap = _chooseStep(28, 12, step);
  const unitGap = _chooseStep(28, 14, step);
  const unitSize = _chooseStep(48, 28, step);
  const maxNumberSize = _chooseStep(154, 48, step);
  const usesGeneric =
    _isCuratedRole(roles?.figure, maxNumberSize, 1.05) ||
    _isCuratedRole(roles?.unit, unitSize, 1.2);
  const figure = usesGeneric
    ? _getCuratedMetricSizes({ ...options, unitGap, unitSize, maxNumberSize })
    : _getClassicMetricSizes({
        contentWidth,
        numberWidth,
        unit,
        unitGap,
        unitSize,
        maxNumberSize,
      });
  return figure
    ? { paddingY, numberGap, unitGap, unitSize, ...figure }
    : undefined;
}

function _fitMetricCopy(
  options: Readonly<
    Pick<
      MetricStepOptions,
      "step" | "contentWidth" | "label" | "detail" | "roles" | "fitLines"
    >
  >,
): { label: FittedTextLines; detail: FittedTextLines | undefined } | undefined {
  const { step, contentWidth, label, detail, roles, fitLines } = options;
  try {
    const fittedLabel = fitLines({
      lines: [label],
      width: contentWidth,
      height: 106,
      requested: _chooseStep(42, 28, step),
      minimum: 28,
      role: roles?.label,
      defaultLineHeight: 1.22,
    });
    const fittedDetail = detail
      ? fitLines({
          lines: [detail],
          width: contentWidth,
          height: 110,
          requested: _chooseStep(28, 20, step),
          minimum: 20,
          role: roles?.detail,
          defaultLineHeight: 1.3,
        })
      : undefined;
    return { label: fittedLabel, detail: fittedDetail };
  } catch {
    return undefined;
  }
}

function _getMetricStackFromStep(
  options: Readonly<MetricStepOptions>,
): MetricContentFit | undefined {
  const sizes = _getMetricSizesFromStep(options);
  const copy = sizes ? _fitMetricCopy(options) : undefined;
  if (!sizes || !copy) {
    return undefined;
  }
  const labelHeight = copy.label.layout
    ? copy.label.layout.height
    : copy.label.lines.length * copy.label.fontSize * 1.22;
  const detailHeight = copy.detail
    ? copy.detail.layout
      ? copy.detail.layout.height
      : copy.detail.lines.length * copy.detail.fontSize * 1.3
    : 0;
  const contentHeight =
    labelHeight + sizes.numberHeight + sizes.numberGap * 2 + detailHeight;
  const requiredHeight = contentHeight + sizes.paddingY * 2 + 2;
  return requiredHeight <= options.height
    ? {
        ...copy,
        ...sizes,
        paddingX: options.paddingX,
        contentHeight,
        requiredHeight,
      }
    : undefined;
}

/**
 * Fits a metric card's label, counter range, optional unit, and detail stack
 * inside the authored canvas bounds.
 */
export function fitMetricStack(
  options: Readonly<FitMetricContentOptions & { fitLines: FitLinesCallback }>,
): MetricContentFit {
  const { width, height, value, from = 0, precision = 0 } = options;
  SceneGeometry.assertFinite({ value: width, name: "metric width" });
  SceneGeometry.assertFinite({ value: height, name: "metric height" });
  const paddingX = 80;
  const contentWidth = width - paddingX * 2 - 2;
  const numberWidth = Math.max(
    ClassicTextMetrics.stageTextUnits(
      formatStageMetric({ value: from, precision }),
    ),
    ClassicTextMetrics.stageTextUnits(formatStageMetric({ value, precision })),
  );
  for (let step = 0; step <= 24; step += 1) {
    const fitted = _getMetricStackFromStep({
      ...options,
      from,
      precision,
      step,
      contentWidth,
      numberWidth,
      paddingX,
    });
    if (fitted) {
      return fitted;
    }
  }
  throw new Error(
    "Metric cannot fit legibly; shorten the copy, reduce the unit, or increase the scene height",
  );
}
