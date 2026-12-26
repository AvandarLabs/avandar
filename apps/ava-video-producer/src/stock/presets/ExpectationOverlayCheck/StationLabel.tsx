import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { CAPTIONS } from "./stationLayout.constants";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./ExpectationOverlayCheck.schema";
import type { ReactNode } from "react";

type Props = {
  item: Input["tests"][number];
  index: number;
  /** The first baseline of the case. */
  y: number;
  type: RoomyType;
  field: "name" | "input";
};

/** The name of a case, or what goes into it. */
export function StationLabel({
  item,
  index,
  y,
  type: { fontSize, drop },
  field,
}: Readonly<Props>): ReactNode {
  const { x, width, maxLines, [field]: room } = CAPTIONS;
  const key = field === "name" ? "label" : "inputLabel";
  return (
    <LabelInRoom
      {...{ x, width, maxLines, fontSize }}
      text={item[key]}
      y={y + room.y + drop}
      bottom={y + room.bottom}
      fit={{
        slotId: `tests.${index}.${key}`,
        fieldPath: ["tests", index, key],
      }}
    />
  );
}
