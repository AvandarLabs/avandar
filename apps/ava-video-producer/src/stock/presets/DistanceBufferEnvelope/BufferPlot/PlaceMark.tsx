import { BUFFER_CUES } from "../bufferCues.constants";
import { MARK_REACH } from "../bufferLayout.constants";
import { MarkKey } from "../MarkKey";
import { SmallMark } from "../SmallMark";
import { Verdict } from "./Verdict";
import type { BufferPlace } from "../getBufferPlaces";
import type { BufferInks } from "../useBufferInks";
import type { ReactNode } from "react";

type Props = {
  place: BufferPlace;
  frame: number;
  inks: BufferInks;
  /** Whether nothing covers its number. */
  isNumbered: boolean;
};

/**
 * A location in the plot. Before the circle is closed all of them look the
 * same. Then the verdict covers the mark, in the same place.
 */
export function PlaceMark(props: Readonly<Props>): ReactNode {
  const { place, frame, inks, isNumbered } = props;
  const { location, index, point } = place;
  return (
    <g>
      <SmallMark
        data-location-position={`${location.x},${location.y}`}
        shape={{ kind: "circle", cx: point.x, cy: point.y, r: MARK_REACH }}
        fill={inks.ground}
        stroke={inks.quiet}
      />
      {/* The number of the verdict takes its place, not a second one. */}
      {isNumbered && frame < BUFFER_CUES.judged ? (
        <MarkKey
          {...{ point, index }}
          part="mark"
          ink={inks.onGround}
          fill={inks.ground}
        />
      ) : undefined}
      <Verdict {...props} />
    </g>
  );
}
