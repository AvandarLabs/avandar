import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../../textFit/textFit.types";

/** The corner of a card before the theme's corner style. */
const CORNER = 6;

/** The outline of a card that travels, and the room inside it. */
export function usePlannerCard({
  pose,
  width,
  height,
}: Readonly<{
  pose: { x: number; y: number };
  width: number;
  height: number;
}>): {
  outline: { width: number; height: number; rx: number; strokeWidth: number };
  container: TextFitContainer;
} {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const rx = scales.corner(CORNER);
  return {
    outline: { width, height, rx, strokeWidth },
    container: {
      left: pose.x,
      top: pose.y,
      ...{ width, height },
      radius: rx,
      stroke: strokeWidth / 2,
    },
  };
}
