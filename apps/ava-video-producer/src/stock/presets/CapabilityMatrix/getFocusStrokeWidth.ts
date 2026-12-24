import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

type Options = Readonly<{
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  stroke: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["stroke"];
}>;

/** The heaviest frame that stays off the words inside it. */
const HEAVIEST_FOCUS = 8;

/**
 * Width of the outline around the focused row or column. `CapabilityFocus`
 * draws it and `CapabilityColumn` keeps its heading inside it.
 */
export function getFocusStrokeWidth({ scales, stroke }: Options): number {
  return Math.min(HEAVIEST_FOCUS, scales.stroke(stroke.default));
}
