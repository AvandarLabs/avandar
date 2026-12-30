import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getBlockBox } from "../blockBoxHelpers";
import { BOUNDARY_CUES } from "../boundaryCues.constants";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  id: string;
  index: number;
  numBlocks: number;
  accent: string;
};

/** The mark at the upper edge, under the middle of the card. */
const TICK = 14;

/** The outline of the asked block answers once: this time is taken. */
export function BlockAnswer({
  frame,
  id,
  index,
  numBlocks,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { reveal, press, exit } = GraphicThemeHooks.useGraphicMotion();
  const strokeWidth = useCappedStroke("emphasis");
  const { asked, answered, turn, calm } = BOUNDARY_CUES;
  const { easing } = reveal;
  if (frame < asked || frame >= calm) {
    return null;
  }
  const shown = getCueProgress({
    ...{ frame, easing, cue: asked, frames: press.duration, last: answered },
  });
  const gone = getCueProgress({
    ...{ frame, easing, cue: turn, frames: exit.duration, last: calm },
  });
  const { x, y, width, height } = getBlockBox({ index, numBlocks });
  const inset = strokeWidth / 2;
  const line = { stroke: accent, strokeWidth };
  return (
    <g data-boundary-answer={id} opacity={shown * (1 - gone)}>
      <SteadyRect
        x={x + inset}
        y={y + inset}
        width={width - strokeWidth}
        height={height - strokeWidth}
        fill="none"
        {...line}
      />
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${x + width / 2} ${y + inset} V${y + TICK}`,
        }}
        profile={sketch.shape}
        {...line}
      />
    </g>
  );
}
