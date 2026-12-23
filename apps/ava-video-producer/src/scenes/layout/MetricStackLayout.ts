import { matchLiteral } from "@avandar/utils";
import { ClassicTextMetrics } from "../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";
import { fitCounterRange } from "./fitCounterRange";
import { formatStageMetric } from "./formatStageMetric";
import { getGenericStageStyleFromRole } from "./getGenericStageStyleFromRole";
import { SceneGeometry } from "./SceneGeometry";
import type { ResolvedTypeStyle } from "../../videoTheme/videoTheme.types";
import type { MetricSceneProps } from "../scenes.types";
import type { FittedTextLines } from "./fitGenericTextLines";

/** Optional stage roles passed into `TextLayout.fitMetricContent`. */
export type MetricTextRoles = {
  figure?: Readonly<ResolvedTypeStyle>;
  label?: Readonly<ResolvedTypeStyle>;
  unit?: Readonly<ResolvedTypeStyle>;
  detail?: Readonly<ResolvedTypeStyle>;
};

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
  roles?: Readonly<MetricTextRoles>;
};

/** Inputs for fitting the metric label or detail on its own. */
export type FitMetricCopyFieldOptions = {
  field: "label" | "detail";
  label: string;
  detail?: string;
  width: number;
  roles?: Readonly<MetricTextRoles>;
};

type FitLinesOptions = {
  lines: string[];
  width: number;
  height: number;
  requested: number;
  minimum: number;
  role?: Readonly<ResolvedTypeStyle>;
  defaultLineHeight: number;
};

type FitLinesCallback = (options: Readonly<FitLinesOptions>) => FittedTextLines;

type MetricStepOptions = {
  step: number;
  contentWidth: number;
  paddingX: number;
  height: number;
  from: number;
  value: number;
  precision: number;
  label: string;
  detail?: string;
  unit?: string;
  roles?: Readonly<MetricTextRoles>;
  fitLines: FitLinesCallback;
};

type ClassicMetricSizeOptions = {
  contentWidth: number;
  from: number;
  value: number;
  precision: number;
  unit: string | undefined;
  unitGap: number;
  unitSize: number;
  maxNumberSize: number;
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

type StepMetricInputs = Pick<
  MetricStepOptions,
  "step" | "contentWidth" | "from" | "value" | "precision" | "unit" | "roles"
>;

type MetricCopyOptions = Pick<
  MetricStepOptions,
  "step" | "contentWidth" | "label" | "detail" | "roles" | "fitLines"
>;

const METRIC_STEPS = Array.from({ length: 25 }, (_, step) => {
  return step;
});

/** The metric card's inner horizontal padding, in pixels. */
const METRIC_PADDING_X = 80;

function _isCuratedRole({
  role,
  sizePx,
  defaultLineHeight,
}: Readonly<{
  role: Readonly<ResolvedTypeStyle> | undefined;
  sizePx: number;
  defaultLineHeight: number;
}>): boolean {
  return Boolean(
    getGenericStageStyleFromRole({ role, sizePx, defaultLineHeight }),
  );
}

function _chooseStep({
  large,
  small,
  step,
}: Readonly<{ large: number; small: number; step: number }>): number {
  return Math.round(large + ((small - large) * step) / 24);
}

function _buildMetricContentWidth(width: number): number {
  return width - METRIC_PADDING_X * 2 - 2;
}

function _getClassicMetricSizes(
  options: Readonly<ClassicMetricSizeOptions>,
): { numberSize: number; numberHeight: number } | undefined {
  const {
    contentWidth,
    from,
    value,
    precision,
    unit,
    unitGap,
    unitSize,
    maxNumberSize,
  } = options;
  const numberWidth = Math.max(
    ClassicTextMetrics.stageTextUnits(
      formatStageMetric({ value: from, precision }),
    ),
    ClassicTextMetrics.stageTextUnits(formatStageMetric({ value, precision })),
  );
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
  const { step, roles } = options;
  const paddingY = _chooseStep({ large: 50, small: 20, step });
  const numberGap = _chooseStep({ large: 28, small: 12, step });
  const unitGap = _chooseStep({ large: 28, small: 14, step });
  const unitSize = _chooseStep({ large: 48, small: 28, step });
  const maxNumberSize = _chooseStep({ large: 154, small: 48, step });
  const usesGeneric =
    _isCuratedRole({
      role: roles?.figure,
      sizePx: maxNumberSize,
      defaultLineHeight: 1.05,
    }) ||
    _isCuratedRole({
      role: roles?.unit,
      sizePx: unitSize,
      defaultLineHeight: 1.2,
    });
  const sizingInput = { ...options, unitGap, unitSize, maxNumberSize };
  const figure = usesGeneric
    ? _getCuratedMetricSizes(sizingInput)
    : _getClassicMetricSizes({
        ...sizingInput,
        unit: options.unit,
      });
  return figure
    ? { paddingY, numberGap, unitGap, unitSize, ...figure }
    : undefined;
}

function _fitMetricLabel(
  options: Readonly<MetricCopyOptions>,
): FittedTextLines {
  const { step, contentWidth, label, roles, fitLines } = options;
  return fitLines({
    lines: [label],
    width: contentWidth,
    height: 106,
    requested: _chooseStep({ large: 42, small: 28, step }),
    minimum: 28,
    role: roles?.label,
    defaultLineHeight: 1.22,
  });
}

function _fitMetricDetail(
  options: Readonly<MetricCopyOptions>,
): FittedTextLines | undefined {
  const { step, contentWidth, detail, roles, fitLines } = options;
  return detail
    ? fitLines({
        lines: [detail],
        width: contentWidth,
        height: 110,
        requested: _chooseStep({ large: 28, small: 20, step }),
        minimum: 20,
        role: roles?.detail,
        defaultLineHeight: 1.3,
      })
    : undefined;
}

function _fitMetricCopy(
  options: Readonly<MetricCopyOptions>,
): { label: FittedTextLines; detail: FittedTextLines | undefined } | undefined {
  try {
    const fittedLabel = _fitMetricLabel(options);
    const fittedDetail = _fitMetricDetail(options);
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

function _fitContent(
  options: Readonly<FitMetricContentOptions & { fitLines: FitLinesCallback }>,
): MetricContentFit {
  const { width, height, from = 0, precision = 0 } = options;
  SceneGeometry.assertFinite({ value: width, name: "metric width" });
  SceneGeometry.assertFinite({ value: height, name: "metric height" });
  const contentWidth = _buildMetricContentWidth(width);
  let fitted: MetricContentFit | undefined;
  METRIC_STEPS.some((step) => {
    fitted = _getMetricStackFromStep({
      ...options,
      from,
      precision,
      step,
      contentWidth,
      paddingX: METRIC_PADDING_X,
    });
    return Boolean(fitted);
  });
  if (!fitted) {
    throw new Error(
      "Metric cannot fit legibly; shorten the copy, reduce the unit, or increase the scene height",
    );
  }
  return fitted;
}

function _fitCopyField(
  options: Readonly<FitMetricCopyFieldOptions & { fitLines: FitLinesCallback }>,
): FittedTextLines | undefined {
  const copyOptions = {
    ...options,
    step: METRIC_STEPS[METRIC_STEPS.length - 1],
    contentWidth: _buildMetricContentWidth(options.width),
  };
  return matchLiteral(options.field, {
    label: () => {
      return _fitMetricLabel(copyOptions);
    },
    detail: () => {
      return _fitMetricDetail(copyOptions);
    },
  });
}

/**
 * Fits a metric card's stack: its label, counter range with optional unit,
 * and detail. Use it wherever a metric card is sized, for example to draw the
 * card or to name the copy to shorten when the card does not fit.
 */
export const MetricStackLayout = {
  /**
   * Fits a metric card's label, counter range, optional unit, and detail
   * stack inside the authored canvas bounds.
   */
  fitContent: _fitContent,
  /**
   * Fits the metric label or detail alone at the stack's most lenient step
   * and content width, through the same fit the stack uses, and throws when
   * it cannot fit. Use it to name the field to shorten when the whole stack
   * does not fit, for example in a text fit diagnostic. Undefined for an
   * absent detail.
   */
  fitCopyField: _fitCopyField,
};
