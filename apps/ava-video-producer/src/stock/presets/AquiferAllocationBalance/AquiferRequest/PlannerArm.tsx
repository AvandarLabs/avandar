import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AQUIFER_PLACES } from "../aquiferPlaces.constants";
import type { ReactNode } from "react";

type Props = { hand: { x: number; y: number } };

const { x, y } = AQUIFER_PLACES.planner;
const HAND_RADIUS = 3;

/** The arm the planner sets the share with, from the shoulder to the hand. */
export function PlannerArm({ hand }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <g data-planner-arm>
        <SteadyShape
          shape={{ kind: "path", d: `M${x} ${y} L${hand.x} ${hand.y}` }}
          profile={sketch.shape}
          stroke={color.highlight}
          strokeWidth={useCappedStroke("emphasis")}
          strokeLinecap="round"
        />
      </g>
      <circle
        data-planner-hand="true"
        cx={hand.x}
        cy={hand.y}
        r={HAND_RADIUS}
        fill={color.highlight}
      />
    </>
  );
}
