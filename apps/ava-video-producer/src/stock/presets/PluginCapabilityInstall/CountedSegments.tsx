import { TALLIES } from "./installPlaces";
import type { ReactNode } from "react";

type Props = { ids: readonly string[]; y: number; accent: string };

/** The free part between a segment and the top of its track. */
const INSET = 3;
/** The free part between a segment and the line under it. */
const FOOT = 5;

/** One segment for each row counted, with a gap to the next. */
export function CountedSegments({
  ids,
  y,
  accent,
}: Readonly<Props>): ReactNode {
  const { trackX, trackHeight, unit, gap } = TALLIES;
  return ids.map((id, index) => {
    return (
      <rect
        key={id}
        data-tally-record={id}
        x={trackX + index * unit + gap / 2}
        y={y + INSET}
        width={unit - gap}
        height={trackHeight - INSET - FOOT}
        fill={accent}
      />
    );
  });
}
