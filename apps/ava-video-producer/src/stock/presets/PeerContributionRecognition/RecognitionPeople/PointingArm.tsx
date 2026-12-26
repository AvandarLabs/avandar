import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  PERSON_SCALE,
  SHOULDERS,
  type Point,
} from "../recognitionLayout.constants";
import type { ReactNode } from "react";

const HAND_RADIUS = 5;

/** The colleague's near arm, in one line from the shoulder to the hand. */
export function PointingArm({
  hand,
  color,
}: Readonly<{ hand: Point; color: string }>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default") * PERSON_SCALE;
  const { x, y } = SHOULDERS.colleague;
  return (
    <g data-person-part="arm" data-person-of="colleague">
      <SteadyShape
        shape={{ kind: "path", d: `M${x} ${y} L${hand.x} ${hand.y}` }}
        profile={sketch.shape}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <circle
        data-pointing-hand="true"
        cx={hand.x}
        cy={hand.y}
        r={HAND_RADIUS}
        fill={color}
      />
    </g>
  );
}
