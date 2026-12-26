import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPartOfWay } from "./getPartOfWay";
import type { Point } from "../../../graphics-common/graphicCommon.types";
import type { CaseLink } from "../clusterScene/getCaseLinksFromInput";
import type { ReactNode } from "react";

type Props = {
  link: CaseLink;
  /** From its pin to its block. */
  points: readonly Point[];
  frame: number;
  accent: string;
};

/** The share of a step in which a line grows to its whole length. */
const GROWING = 0.4;
/** The share of a step after which it begins to go. */
const LEAVING = 0.75;
/** It is gone this long before the next step begins. */
const PAUSE = 0.5;
/** The part of a line that its first frame shows. */
const FIRST_PART = 0.05;

/** A line from the pin of a case to its block, gone before the next one. */
export function IdentityGuide({
  link: { id, cue, end },
  points,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { dash, sketch } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const strokeWidth = useCappedStroke("default");
  const step = end - cue;
  const gone = getSteadyProgress({
    frame,
    from: cue + step * LEAVING,
    to: end - PAUSE,
    easing: motion.dissolve.easing,
  });
  if (frame < cue || gone >= 1) {
    return null;
  }
  const grown = getCueProgress({
    ...{ frame, cue },
    frames: motion.scale(step * GROWING),
    last: cue + step * GROWING,
    easing: motion.travel.easing,
  });
  const share = Math.max(FIRST_PART, grown);
  const way = getPartOfWay({ points, share })
    .map(({ x, y }) => {
      return `${x} ${y}`;
    })
    .join(" L");
  return (
    <g data-identity-guide={id}>
      <SteadyShape
        shape={{ kind: "path", d: `M${way}` }}
        profile={sketch.shape}
        stroke={accent}
        strokeWidth={strokeWidth}
        strokeDasharray={dash.guide.join(" ")}
        opacity={1 - gone}
      />
    </g>
  );
}
