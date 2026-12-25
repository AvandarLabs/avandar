import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  id: string;
  /** Where the ball stopped. */
  observedX: number;
  /** Where the learner's flag stands. */
  targetX: number;
  y: number;
};

/** From the middle of the lane. */
const BRACKET = { top: 24, bottom: 32 };
/** Half of the diamond that marks a prediction the ball stopped right on. */
const DIAMOND = 4;

/** How far the stop is from one flag, or a diamond where it is the same. */
export function DistanceBracket({
  id,
  observedX,
  targetX,
  y,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const [top, bottom] = [y + BRACKET.top, y + BRACKET.bottom];
  const isExact = observedX === targetX;
  const d = isExact
    ? `M${targetX} ${top} l${DIAMOND} ${DIAMOND} l${-DIAMOND} ${DIAMOND} l${-DIAMOND} ${-DIAMOND} Z`
    : `M${targetX} ${top} V${bottom} H${observedX} V${top}`;
  return (
    <g data-distance-bracket={id}>
      <SteadyShape
        shape={{ kind: "path", d }}
        profile={sketch.shape}
        fill={isExact ? color.highlight : "none"}
        stroke={color.highlight}
        strokeWidth={useCappedStroke("hairline")}
      />
    </g>
  );
}
