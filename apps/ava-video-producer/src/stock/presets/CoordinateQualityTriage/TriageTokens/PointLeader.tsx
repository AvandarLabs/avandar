import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TRIAGE_CUES } from "../triageCues.constants";
import type { TriagedRow } from "../makeCoordinateTriageFromInputAndFrame";
import type { Line } from "../mapPlaces/mapPlaces.types";
import type { ReactNode } from "react";

type Props = {
  row: TriagedRow;
  leader: Line;
  frame: number;
  color: string;
  strokeWidth: number;
};

/** The line from a point on the map to its row. It comes with the point. */
export function PointLeader({
  row: { id, landsAt },
  leader,
  frame,
  color,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const corners = leader.map(({ x, y }) => {
    return `${x} ${y}`;
  });
  return (
    <g
      data-leader={id}
      opacity={getCueProgress({
        frame,
        cue: landsAt,
        frames: motion.chip,
        last: landsAt + TRIAGE_CUES.step,
        easing: motion.reveal.easing,
      })}
    >
      <SteadyShape
        data-row-association={id}
        shape={{ kind: "path", d: `M${corners.join(" L")}` }}
        profile={sketch.shape}
        fill="none"
        {...{ stroke: color, strokeWidth }}
      />
    </g>
  );
}
