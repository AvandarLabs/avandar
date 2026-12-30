import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { NUMBER_BOX } from "./displacementPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  /** The place of the location in the input. */
  index: number;
  x: number;
  y: number;
  slotId: string;
};

/** Half the width of a digit, as a share of its size. */
const HALF_DIGIT = 0.28;

/** The number of a location on a map, with its middle on the given place. */
export function PlaceNumber({
  index,
  x,
  y,
  slotId,
}: Readonly<Props>): ReactNode {
  const room = {
    text: String(index + 1),
    width: 2 * NUMBER_BOX.halfWidth,
    maxLines: 1,
    y: y + 4,
    bottom: y + NUMBER_BOX.halfHeight - 2,
  };
  const type = useRoomyType({ step: "3xs", rooms: [room] });
  return (
    <RoomyLabel
      {...room}
      x={x - HALF_DIGIT * type.fontSize}
      type={type}
      fit={{ slotId, fieldPath: ["locations", index, "id"] }}
    />
  );
}
