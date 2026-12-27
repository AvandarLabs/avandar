import { getArmPathFromShoulder } from "../../../primitives/PersonGlyph/getArmPathFromShoulder/getArmPathFromShoulder";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PERSON_SIZE, type Point } from "../remedyLayout.constants";
import type { ReactNode } from "react";

type Props = {
  shoulder: Point;
  side: "left" | "right";
  /** Nothing is painted while the hand hangs down. */
  hand: Point | undefined;
  color: string;
  [data: `data-${string}`]: string;
};

/** The size at which a person's lines have the theme's own weight. */
const USUAL_SIZE = 48;

/** An arm that somebody at the object holds out, from the shoulder on. */
export function ReachingArm({
  shoulder,
  side,
  hand,
  color,
  ...marks
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth =
    (useCappedStroke("default") * 1.25 * PERSON_SIZE) / USUAL_SIZE;
  return hand ? (
    <g {...marks} data-hand-x={hand.x} data-hand-y={hand.y}>
      <SteadyShape
        shape={{
          kind: "path",
          d: getArmPathFromShoulder({
            shoulder,
            hand,
            size: PERSON_SIZE,
            side,
          }),
        }}
        profile={sketch.shape}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  ) : undefined;
}
