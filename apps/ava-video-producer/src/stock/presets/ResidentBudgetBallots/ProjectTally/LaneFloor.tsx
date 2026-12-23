import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TALLY_LANES } from "../ballotScene/ballotScene.constants";
import type { ReactNode } from "react";

type Props = { x: number; width: number; isAbstention: boolean };

/** Clear of the lowest paper, even when both are drawn by hand. */
const FLOOR_TOP = TALLY_LANES.bottom + 2;

/** The line papers pile up on, which shows an empty lane as a place. */
export function LaneFloor({
  x,
  width,
  isAbstention,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = scales.stroke(tokens.stroke.hairline);
  const y = FLOOR_TOP + strokeWidth / 2;
  return (
    <SteadyShape
      shape={{ kind: "path", d: `M${x} ${y} L${x + width} ${y}` }}
      profile={tokens.sketch.shape}
      stroke={isAbstention ? tokens.color.highlight : tokens.color.inactive}
      strokeWidth={strokeWidth}
    />
  );
}
