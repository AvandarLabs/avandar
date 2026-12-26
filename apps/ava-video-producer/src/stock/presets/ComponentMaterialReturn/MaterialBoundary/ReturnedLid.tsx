import { Motion } from "../../../../motion";
import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MATERIAL_CUES } from "../materialCues.constants";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  left: number;
  right: number;
  /** The upper edge of the walls that it covers. */
  top: number;
  stroke: string;
  strokeWidth: number;
};

/** The closed lid lies this far above the walls, and rises this much. */
const LID = { above: 7, rise: 26, overhang: 3 };

/** The lid of the returned device, until it is taken away. */
export function ReturnedLid({
  frame,
  left,
  right,
  top,
  ...line
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { duration, easing } = GraphicThemeHooks.useGraphicMotion().depart;
  const { openLid, lidIsGone } = MATERIAL_CUES;
  const away = getCueProgress({
    frame,
    cue: openLid + 1,
    frames: duration,
    last: lidIsGone,
    easing,
  });
  const y = top - LID.above - Motion.mix({ t: away, from: 0, to: LID.rise });
  return away < 1 ? (
    <g data-returned-lid="physical" opacity={1 - away}>
      <SteadyShape
        {...line}
        profile={sketch.shape}
        fill="none"
        shape={{
          kind: "path",
          d: `M${left - LID.overhang} ${y}H${right + LID.overhang}`,
        }}
      />
    </g>
  ) : undefined;
}
