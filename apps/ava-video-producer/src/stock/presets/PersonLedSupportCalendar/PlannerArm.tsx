import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PLANNER, type PlannerPoint } from "./plannerPlaces";
import type { ReactNode } from "react";

type Props = {
  person: "participant" | "worker";
  /** The way along the lane that ends at the hand. */
  way: readonly PlannerPoint[];
  color: string;
};

/** The heaviest arm that fits between the days and a hand under it. */
const HEAVIEST = 5;
/** From each shoulder down to the lane, past the names of the days. */
const SHOULDERS = {
  participant: [
    { x: 74, y: 47 },
    { x: 100, y: PLANNER.armY },
  ],
  worker: [
    { x: 887, y: 46 },
    { x: 884, y: PLANNER.armY },
  ],
} as const;

/** An arm from the shoulder over the lane to the hand at its end. */
export function PlannerArm({ person, way, color }: Readonly<Props>): ReactNode {
  const { sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const hand = way[way.length - 1];
  const points = [...SHOULDERS[person], ...way].map(({ x, y }) => {
    return `${x} ${y}`;
  });
  return (
    <g>
      <g {...{ [`data-${person}-arm`]: "" }}>
        <SteadyShape
          shape={{ kind: "path", d: `M${points.join(" L")}` }}
          profile={sketch.shape}
          stroke={color}
          strokeWidth={Math.min(scales.stroke(stroke.heavy), HEAVIEST)}
          strokeLinejoin="round"
        />
      </g>
      <circle
        {...{ [`data-${person}-hand`]: "" }}
        cx={hand.x}
        cy={hand.y}
        r={6}
        fill={color}
      />
    </g>
  );
}
