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

type MetricCopyFieldOptions = {
  field: FitMetricCopyFieldOptions["field"];
  props: Readonly<Pick<MetricSceneProps, "label" | "detail">>;
  bounds: Readonly<Pick<Rect, "width">>;
  text: ResolvedVideoSemantic["text"];
};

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

function _fitContent({
  props,
  bounds,
  text,
}: Readonly<{
  props: Readonly<
    Pick<
      MetricSceneProps,
      "label" | "value" | "from" | "unit" | "precision" | "detail"
    >
  >;
  bounds: Readonly<Pick<Rect, "width" | "height">>;
  text: ResolvedVideoSemantic["text"];
}>): MetricContentFit {
  return TextLayout.fitMetricContent({
    ...props,
    width: bounds.width,
    height: bounds.height,
    roles: _createMetricRolesFromText(text),
  });
}

function _fitCopyField({
  field,
  props,
  bounds,
  text,
}: Readonly<MetricCopyFieldOptions>): FittedTextLines | undefined {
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
