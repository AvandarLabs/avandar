import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { BOXES, PLOT } from "./gridPlaces.constants";
import type { Input } from "./SpatialGridBinning.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "copy" | "labels">;

/** The title, a heading over each half, and what the boxes count. */
export function GridHeadings({
  copy: { context, before, after },
  labels: { unit },
}: Readonly<Props>): ReactNode {
  const column = { maxLines: 3, y: 58, bottom: 101 };
  const title = { maxLines: 1, y: 28, bottom: 44, width: 864 };
  const result = { x: BOXES.x, width: BOXES.width };
  const headings = [
    { id: "context", text: context, x: PLOT.x, ...title },
    { id: "before", text: before, x: PLOT.x, width: 370, ...column },
    { id: "after", text: after, ...result, ...column },
  ];
  const unitRoom = { text: unit, ...result, maxLines: 2, y: 116, bottom: 129 };
  const type = useRoomyType({ step: "xs", rooms: headings });
  const unitType = useRoomyType({ step: "3xs", rooms: [unitRoom] });
  return (
    <g>
      {headings.map(({ id, ...heading }) => {
        return (
          <RoomyLabel
            key={id}
            {...{ ...heading, type }}
            fit={{ slotId: `copy.${id}`, fieldPath: ["copy", id] }}
          />
        );
      })}
      <RoomyLabel
        {...unitRoom}
        type={unitType}
        fit={{ slotId: "labels.unit", fieldPath: ["labels", "unit"] }}
      />
    </g>
  );
}
