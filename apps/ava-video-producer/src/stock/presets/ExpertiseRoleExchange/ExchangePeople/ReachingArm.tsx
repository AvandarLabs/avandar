import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  PERSON_SCALE,
  SHOULDER_Y,
  type Point,
} from "../exchangeLayout.constants";
import type { ReactNode } from "react";

/** One inner arm, in one line from the shoulder to the hand. */
export function ReachingArm({
  shoulderX,
  hand,
  accent,
}: Readonly<{ shoulderX: number; hand: Point; accent: string }>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default") * PERSON_SCALE;
  return (
    <SteadyShape
      shape={{
        kind: "path",
        d: `M${shoulderX} ${SHOULDER_Y} L${hand.x} ${hand.y}`,
      }}
      profile={sketch.shape}
      stroke={accent}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
    />
  );
}
