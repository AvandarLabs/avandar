import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { TABLE } from "./setbackPlaces.constants";
import type { Plot } from "./getPlotsFromInput";
import type { useRowRooms } from "./useRowRooms";
import type { ReactNode } from "react";

type Props = {
  plot: Plot;
  index: number;
  rooms: ReturnType<typeof useRowRooms>;
  hasSizes: boolean;
};

/** What is left of a plot: a size, and words if it is nothing. */
export function RestCell({
  plot: { rest, isEmpty },
  index,
  rooms,
  hasSizes,
}: Readonly<Props>): ReactNode {
  return (
    <g data-envelope-width={rest.width} data-envelope-height={rest.height}>
      {hasSizes ? (
        <RoomyLabel
          {...rooms.rest}
          x={TABLE.restX}
          type={rooms.types.row}
          fit={{
            slotId: `parcels.${index}.insetDimensions`,
            fieldPath: ["setback"],
          }}
        />
      ) : undefined}
      {isEmpty ? (
        <RoomyLabel
          {...rooms.empty}
          x={TABLE.restX}
          type={rooms.types.empty}
          fit={{
            slotId: `parcels.${index}.empty`,
            fieldPath: ["copy", "empty"],
          }}
        />
      ) : undefined}
    </g>
  );
}
