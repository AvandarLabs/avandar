import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PLAN_PANELS } from "./planLayout.constants";
import type { TextFitContainer } from "../../textFit/textFit.types";

/** The inside of one of the two sides, which its words have to stay in. */
export function usePanelContainer(
  side: keyof typeof PLAN_PANELS,
): TextFitContainer {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("default");
  const { x, y, width, height } = PLAN_PANELS[side];
  return {
    left: x,
    top: y,
    width,
    height,
    radius: scales.corner(corner.panel),
    stroke: strokeWidth / 2,
  };
}
