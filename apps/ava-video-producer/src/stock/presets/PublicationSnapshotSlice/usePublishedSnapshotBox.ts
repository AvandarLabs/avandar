import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";

/** The visible frame and the text it encloses share this rounded box. */
export function usePublishedSnapshotBox(): TextFitContainer {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return {
    left: 500,
    top: 142,
    width: 416,
    height: 402,
    radius: scales.corner(tokens.corner.cell),
    stroke: 0.5,
  };
}
