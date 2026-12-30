import { MARK_REACH } from "../bufferLayout.constants";
import { PlaceMark } from "./PlaceMark";
import { PlotLines } from "./PlotLines";
import type { Input } from "../DistanceBufferEnvelope.schema";
import type { BufferPlace } from "../getBufferPlaces";
import type { BufferInks } from "../useBufferInks";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  places: readonly BufferPlace[];
  frame: number;
  inks: BufferInks;
};

/** Marks closer than this lie on each other, and none shows a number. */
const APART = 2 * MARK_REACH + 2;

/** Whether no other mark covers a part of this one, or the other way round. */
function _hasRoom({
  place,
  places,
}: Readonly<{
  place: BufferPlace;
  places: readonly BufferPlace[];
}>): boolean {
  const { x, y } = place.point;
  return places.every(({ index, point }) => {
    return (
      index === place.index || Math.hypot(point.x - x, point.y - y) >= APART
    );
  });
}

/** The plane with the origin, the points and the circle that judges them. */
export function BufferPlot({
  input,
  places,
  frame,
  inks,
}: Readonly<Props>): ReactNode {
  // No line may run through the number of a mark, so all marks are painted
  // over all lines.
  return (
    <g>
      <PlotLines {...{ input, places, frame, inks }} />
      <g data-plot-marks="">
        {places.map((place) => {
          return (
            <PlaceMark
              key={place.location.id}
              {...{ place, frame, inks }}
              isNumbered={_hasRoom({ place, places })}
            />
          );
        })}
      </g>
    </g>
  );
}
