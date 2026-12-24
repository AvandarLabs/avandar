import {
  TextLayout,
  type FitMetricCopyFieldOptions,
  type FittedTextLines,
  type MetricContentFit,
  type MetricTextRoles,
} from "../layout/TextLayout";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";
import type { Rect } from "../layout/SceneGeometry";
import type { MetricSceneProps } from "../scenes.types";

function _createMetricRolesFromText(
  text: ResolvedVideoSemantic["text"],
): MetricTextRoles {
  return {
    figure: text.stage.figure,
    label: text.stage.caption,
    unit: text.stage.sceneBody,
    detail: text.stage.sceneBody,
  };
}

/** The smallest number a metric card shows, in pixels. */
const MIN_NUMBER_SIZE = 48;

type MetricCopy = Readonly<
  Pick<
    MetricSceneProps,
    "label" | "value" | "from" | "unit" | "precision" | "detail" | "settled"
  >
>;

/**
 * The stack with its number small enough for letters a theme sets wide apart.
 * The stack only estimates the widths of some fonts, and those estimates leave
 * letter spacing out.
 */
function _fitNumberSpacing({
  fitted,
  props,
  width,
  text,
}: Readonly<{
  fitted: MetricContentFit;
  props: MetricCopy;
  width: number;
  text: ResolvedVideoSemantic["text"];
}>): MetricContentFit {
  const { figure: role, unit: unitRole } = _createMetricRolesFromText(text);
  const { numberSize, unitSize } = fitted;
  const spacing = role?.letterSpacing ?? 0;
  const isMeasured = Boolean(
    TextLayout.measureTextRun({ text: "0", fontSize: numberSize, role }),
  );
  if (isMeasured || spacing <= 0) {
    return fitted;
  }
  const { from = 0, value, precision = 0, unit } = props;
  const { figureWidth, widestText } = TextLayout.getCounterRangeEnvelope({
    from,
    to: value,
    precision,
    fontSize: numberSize,
    role,
  });
  const unitWidth = unit
    ? fitted.unitGap +
      TextLayout.measureTextWidth({
        text: unit,
        fontSize: unitSize,
        role: unitRole,
      })
    : 0;
  const room = width - fitted.paddingX * 2 - 2 - unitWidth;
  const widthPerPixel = figureWidth / numberSize + spacing * widestText.length;
  const roomySize = Math.max(MIN_NUMBER_SIZE, Math.floor(room / widthPerPixel));
  // The row keeps its height, so nothing else in the stack changes.
  return { ...fitted, numberSize: Math.min(numberSize, roomySize) };
}

function _fitContent({
  props,
  bounds,
  text,
}: Readonly<{
  props: MetricCopy;
  bounds: Readonly<Pick<Rect, "width" | "height">>;
  text: ResolvedVideoSemantic["text"];
}>): MetricContentFit {
  const fitted = TextLayout.fitMetricContent({
    ...props,
    width: bounds.width,
    height: bounds.height,
    roles: _createMetricRolesFromText(text),
  });
  return props.settled
    ? _fitNumberSpacing({ fitted, props, width: bounds.width, text })
    : fitted;
}

function _fitCopyField({
  field,
  props,
  bounds,
  text,
}: Readonly<{
  field: FitMetricCopyFieldOptions["field"];
  props: Readonly<Pick<MetricSceneProps, "label" | "detail">>;
  bounds: Readonly<Pick<Rect, "width">>;
  text: ResolvedVideoSemantic["text"];
}>): FittedTextLines | undefined {
  return TextLayout.fitMetricCopyField({
    field,
    label: props.label,
    detail: props.detail,
    width: bounds.width,
    roles: _createMetricRolesFromText(text),
  });
}

/**
 * Fits the metric card. `useMetricScene` draws with `fitContent`, and
 * `evaluateTypographyOrMetricShot` runs `fitContent` as the metric check and
 * `fitCopyField` to name the label or detail to shorten, so the stack the
 * scene draws is the one its preflight accepted.
 */
export const MetricLayout = {
  /** Fits the label, counter range, unit and detail into the bounds. */
  fitContent: _fitContent,
  /** Fits the label or detail alone at the stack's most lenient step. */
  fitCopyField: _fitCopyField,
};
