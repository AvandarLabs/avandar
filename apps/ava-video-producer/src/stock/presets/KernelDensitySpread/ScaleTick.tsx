import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SCALE } from "./kernelPlaces.constants";
import type { ReactNode } from "react";

/** How far it stands out above the scale, away from the figures. */
const REACH = 7;

/** Where a value lies on the scale, as a share of its length. */
export function ScaleTick({ share }: Readonly<{ share: number }>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const x = SCALE.x + share * SCALE.width;
  const line = {
    shape: {
      kind: "line",
      x1: x,
      x2: x,
      y1: SCALE.y - REACH,
      y2: SCALE.y + SCALE.height,
    },
    profile: sketch.shape,
  } as const;
  return (
    <g data-scale-tick={share}>
      <SteadyShape
        {...line}
        stroke={color.ground}
        strokeWidth={strokeWidth * 3}
      />
      <SteadyShape {...line} stroke={color.text} strokeWidth={strokeWidth} />
    </g>
  );
}
