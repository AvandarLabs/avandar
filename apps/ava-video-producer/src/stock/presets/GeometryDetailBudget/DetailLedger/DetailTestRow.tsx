import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { usePaintedWidth } from "../../../primitives/RoomyLabel/usePaintedWidth";
import { TEST_ROWS } from "../detailPlaces.constants";
import { TestRowPoint } from "./TestRowPoint";
import { useTestRowRooms } from "./useTestRowRooms";
import type { DetailTest } from "../getDetailStateFromInput";
import type { ReactNode } from "react";

type Props = {
  test: DetailTest;
  /** Its place in the list. */
  index: number;
  frame: number;
  accent: string;
  tolerance: number;
  isDecided: boolean;
};

const { chordX, distanceRight, verdictX } = TEST_ROWS;

/**
 * One test as the plot shows it at the same time: the ends of the chord, the
 * farthest point, its distance, and the verdict against the tolerance.
 */
export function DetailTestRow({
  test,
  index,
  frame,
  accent,
  tolerance,
  isDecided,
}: Readonly<Props>): ReactNode {
  const rooms = useTestRowRooms({ test, index, tolerance });
  const { chord, number, distance, verdict, type } = rooms;
  const distanceX =
    distanceRight - usePaintedWidth({ rooms: [distance], type });
  const outcome = test.split ? "kept" : "removed";
  const getFit = (slot: string) => {
    return { slotId: `events.${index}.${slot}`, fieldPath: ["vertices"] };
  };
  return (
    <g data-detail-row={index}>
      <RoomyLabel {...{ ...chord, type, x: chordX }} fit={getFit("chord")} />
      {frame < test.farthestAt ? undefined : (
        <TestRowPoint
          {...{ number, type, accent }}
          state={isDecided ? outcome : "open"}
          fit={getFit("farthest")}
        />
      )}
      {frame < test.distanceAt ? undefined : (
        <g data-row-distance={test.distance}>
          <RoomyLabel
            {...{ ...distance, type, x: distanceX }}
            fit={getFit("distance")}
          />
        </g>
      )}
      {isDecided ? (
        <g data-verdict={outcome}>
          <RoomyLabel
            {...{ ...verdict, type, x: verdictX }}
            fit={getFit("verdict")}
          />
        </g>
      ) : undefined}
    </g>
  );
}
