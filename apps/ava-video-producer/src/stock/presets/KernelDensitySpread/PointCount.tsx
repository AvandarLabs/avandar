import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { COLUMN } from "./kernelPlaces.constants";
import { SourceMark } from "./SourceMark";
import type { ReactNode } from "react";

/** How many points there are, beside the dot that stands for one. */
export function PointCount({
  numPoints,
}: Readonly<{ numPoints: number }>): ReactNode {
  const count = {
    text: String(numPoints),
    width: 100,
    maxLines: 1,
    y: 438,
    bottom: 446,
  };
  const type = useRoomyType({ step: "xs", rooms: [count] });
  return (
    <>
      <SourceMark x={COLUMN.x + 5} y={count.y - 5} />
      <RoomyLabel
        {...{ ...count, x: COLUMN.x + 18, type }}
        fit={{ slotId: "points.count", fieldPath: ["points"] }}
      />
    </>
  );
}
