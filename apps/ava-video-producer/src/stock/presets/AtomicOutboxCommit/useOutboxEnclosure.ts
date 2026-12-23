import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";

/** Provides the transaction outline for the enclosure and its captions. */
export function useOutboxEnclosure(): TextFitContainer {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return {
    left: 70,
    top: 140,
    width: 820,
    height: 360,
    radius: scales.corner(tokens.corner.cell),
    stroke: 0.5,
  };
}
