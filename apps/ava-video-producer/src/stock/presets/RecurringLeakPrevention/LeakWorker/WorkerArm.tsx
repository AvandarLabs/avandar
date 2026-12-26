import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PERSON_SCALE, SHOULDER } from "../leakLayout.constants";
import type { LeakScene } from "../useLeakScene";
import type { ReactNode } from "react";

const HAND_RADIUS = 5;

/** The worker's near arm, in one line from the shoulder to the hand. */
export function WorkerArm({
  hand,
  accent,
}: Readonly<Pick<LeakScene, "hand"> & { accent: string }>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default") * PERSON_SCALE;
  return (
    <g data-worker-part="arm">
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${SHOULDER.x} ${SHOULDER.y} L${hand.x} ${hand.y}`,
        }}
        profile={sketch.shape}
        stroke={accent}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <circle
        data-repair-hand="true"
        cx={hand.x}
        cy={hand.y}
        r={HAND_RADIUS}
        fill={accent}
      />
    </g>
  );
}
