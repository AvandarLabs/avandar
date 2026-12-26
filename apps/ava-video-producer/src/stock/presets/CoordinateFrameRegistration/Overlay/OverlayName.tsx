import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { LABEL_ROOMS } from "../labelRooms.constants";
import { GRID } from "../registrationPlaces.constants";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = { text: string; color: string; type: RoomyType };

/** From the first grid to the name of the second one, past the last number. */
const NAME_GAP = 28;

/** Whose numbers they are that stand along the first grid. */
export function OverlayName({
  text,
  color,
  type: { fontSize, drop },
}: Readonly<Props>): ReactNode {
  const room = LABEL_ROOMS.overlayName;
  return (
    <LabelInRoom
      {...{ ...room, text, color, fontSize }}
      x={GRID.left.source + GRID.size + NAME_GAP}
      y={room.y + drop}
      fit={{ slotId: "overlay.name", fieldPath: ["frames", "target"] }}
    />
  );
}
