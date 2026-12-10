import { TextLayout, type MetricContentFit } from "../layout/TextLayout";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";
import type { Rect } from "../layout/SceneGeometry";
import type { MetricSceneProps } from "../scenes.types";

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
    roles: {
      figure: text.stage.figure,
      label: text.stage.caption,
      unit: text.stage.sceneBody,
      detail: text.stage.sceneBody,
    },
  });
}

/**
 * Fits the metric card. `useMetricScene` draws with it and
 * `evaluateTypographyOrMetricShot` runs it as the metric check, so the stack
 * the scene draws is the one its preflight accepted.
 */
export const MetricLayout = {
  /** Fits the label, counter range, unit and detail into the bounds. */
  fitContent: _fitContent,
};
