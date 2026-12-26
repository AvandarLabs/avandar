import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { CASE_ROOMS, OFF_VIEW } from "./caseRooms.constants";
import { useQuietColors } from "./useQuietColors";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = {
  /** The place of the case in the list. */
  index: number;
  x: number;
  /** Its baseline at the usual size. */
  y: number;
  type: RoomyType;
};

/** Says in a `CaseRow` that its case is on the other side of the globe. */
export function OffViewSign({
  index,
  x,
  y,
  type: { fontSize, drop },
}: Readonly<Props>): ReactNode {
  const { text: color } = useQuietColors();
  return (
    <LabelInRoom
      width={CASE_ROOMS.sign.width}
      maxLines={CASE_ROOMS.sign.maxLines}
      text={OFF_VIEW}
      fit={{
        slotId: `incidents.${index}.offView`,
        fieldPath: ["incidents", index],
      }}
      {...{ x, color, fontSize }}
      y={y + drop}
      // It ends with its line, so its letters stay on that line.
      bottom={y + drop + fontSize / 4}
    />
  );
}
