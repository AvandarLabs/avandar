import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CENTER_X, DECK } from "./argumentLayout.constants";
import { RAIL_CUE, RAIL_JOINED } from "./argumentSchedule";
import { BridgeLine } from "./BridgeLine";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  id: string;
  accent: string;
  y: number;
  width: number;
  isSuggested: boolean;
};

/** Half of what shows of the rail as it sets out, so its first frame shows. */
const FIRST_HALF = 10;
/** Room above and below the rail for its width and a hand-drawn wobble. */
const MARGIN = 12;

/**
 * The one rail over all reasons. It grows from the middle to both ends and
 * reaches them on the same frame at every tempo.
 */
export function PremiseRail({
  frame,
  id,
  accent,
  y,
  width,
  isSuggested,
}: Readonly<Props>): ReactNode {
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  if (frame < RAIL_CUE) {
    return null;
  }
  const half = Motion.mix({
    t: getSteadyProgress({
      frame,
      from: RAIL_CUE - 1,
      to: RAIL_JOINED,
      easing,
    }),
    from: FIRST_HALF,
    to: CENTER_X - DECK.left,
  });
  return (
    <g data-bridge-deck="true">
      <BridgeLine
        id={`${id}-rail`}
        accent={accent}
        from={{ x: DECK.left, y }}
        to={{ x: DECK.right, y }}
        width={width}
        isSuggested={isSuggested}
        // The stub to the connective stands on a dash and not on a gap.
        dashCenter={CENTER_X - DECK.left}
        shown={{
          x: CENTER_X - half,
          y: y - MARGIN,
          width: 2 * half,
          height: 2 * MARGIN,
        }}
      />
    </g>
  );
}
