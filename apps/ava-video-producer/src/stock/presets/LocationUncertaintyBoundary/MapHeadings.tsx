import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { getHeadingRooms } from "./getHeadingRooms";
import { LOCATION_CUES } from "./locationCues";
import { MapHeading } from "./MapHeading";
import type { Input } from "./LocationUncertaintyBoundary.schema";
import type { ReactNode } from "react";

type Props = { copy: Input["copy"]; frame: number; accent: string };

/**
 * What the graphic is about, what the points are, and what the lists hold. No
 * district is called possible before the circles are whole.
 */
export function MapHeadings({
  copy,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const rooms = getHeadingRooms(copy);
  return (
    <g>
      <MapHeading {...{ rooms }} field="context" x={50} />
      <circle cx={56} cy={73} r={4} fill={accent} />
      <MapHeading {...{ rooms }} field="nominal" x={70} />
      <MapHeading {...{ rooms }} field="unit" x={480} />
      <CueFadeIn
        frame={frame}
        cue={LOCATION_CUES.answers}
        last={LOCATION_CUES.answersLast}
        step="reveal"
      >
        <MapHeading {...{ rooms }} field="possible" x={480} />
      </CueFadeIn>
    </g>
  );
}
