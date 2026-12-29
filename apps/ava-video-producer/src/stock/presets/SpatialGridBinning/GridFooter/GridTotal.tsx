import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { BOXES, ONE_LINE } from "../gridPlaces.constants";
import type { Input } from "../SpatialGridBinning.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

/** The room of the name of the total, and of the total itself. */
const NAME = { width: 360, maxLines: 3, y: 484, bottom: 498 };
const VALUE = { width: 48, maxLines: ONE_LINE, y: 484, bottom: 489 };

/** How many points there are. This figure never changes. */
export function GridTotal({
  input: { points, labels },
}: Readonly<Props>): ReactNode {
  const name = { ...NAME, text: labels.total };
  const value = { ...VALUE, text: String(points.length) };
  const { fontSize, drop } = useRoomyType({
    step: "3xs",
    rooms: [name, value],
  });
  return (
    <g>
      <LabelInRoom
        {...{ ...name, fontSize, y: name.y + drop }}
        x={BOXES.x}
        fit={{ slotId: "labels.total", fieldPath: ["labels", "total"] }}
      />
      <LabelInRoom
        {...{ ...value, fontSize, y: value.y + drop }}
        x={BOXES.x + BOXES.width}
        anchor="end"
        fit={{ slotId: "points.total", fieldPath: ["points"] }}
      />
    </g>
  );
}
