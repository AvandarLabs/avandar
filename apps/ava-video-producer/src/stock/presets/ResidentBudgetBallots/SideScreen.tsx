import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SIDE_SCREEN } from "./ballotScene/ballotScene.constants";
import type { ReactNode } from "react";

/**
 * The screen abstaining papers wait behind, so that they never go near the
 * box. It has the color of the lane it stands over. Papers paint before it.
 */
export function SideScreen({
  opacity,
}: Readonly<{ opacity: number }>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { x, width, top, height } = SIDE_SCREEN;
  return (
    <SteadyRect
      data-side-screen="abstentions"
      x={x}
      y={top}
      width={width}
      height={height}
      opacity={opacity}
      fill={tokens.color.surface}
      stroke={tokens.color.highlight}
      strokeWidth={scales.stroke(tokens.stroke.hairline)}
    />
  );
}
