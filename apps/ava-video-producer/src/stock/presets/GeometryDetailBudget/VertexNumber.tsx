import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { NUMBER_BOX } from "./detailPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  /** The place of the point in the input. */
  index: number;
  x: number;
  y: number;
};

/** Half the width of a digit, as a share of its size. */
const HALF_DIGIT = 0.28;

/** The number of a point on the plot, with its middle on the given place. */
export function VertexNumber({ index, x, y }: Readonly<Props>): ReactNode {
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
      fit={{
        slotId: `vertices.${index}.number`,
        fieldPath: ["vertices", index],
      }}
    />
  );
}
