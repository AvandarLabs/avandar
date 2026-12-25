import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { getPartLabelRoom, PART_INSET } from "./getPartLabelRoom";
import { SERVICE_PART } from "./getServiceLayoutFromInput";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ServicePoint } from "./serviceWorkerPose";
import type { ReactNode } from "react";

type Props = {
  text: string;
  fieldPath: ReadonlyArray<string | number>;
  /** The upper left corner of the part. */
  place: ServicePoint;
  type: RoomyType;
  /** The part's corner, and half of its edge. */
  outline: { radius: number; stroke: number };
};

/** The name on a part, which stays inside its outline. */
export function ServiceModuleLabel({
  text,
  fieldPath,
  place: { x, y },
  type,
  outline,
}: Readonly<Props>): ReactNode {
  const { width, height } = SERVICE_PART;
  const room = getPartLabelRoom(text);
  return (
    <RoomyLabel
      {...room}
      x={x + PART_INSET}
      y={y + room.y}
      bottom={y + room.bottom}
      type={type}
      card="surface"
      fit={{
        slotId: fieldPath.join("."),
        fieldPath,
        container: { left: x, top: y, width, height, ...outline },
      }}
    />
  );
}
