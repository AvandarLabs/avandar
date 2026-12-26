import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { LABEL_ROOMS } from "../labelRooms.constants";
import { DIGIT_MIDDLE, GRID } from "../registrationPlaces.constants";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Axis } from "../registrationPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  axis: Axis;
  /** In numbers of the first grid. */
  at: number;
  text: string;
  color: string;
  type: RoomyType;
  /** The most room it has from its first letter to its last. */
  width: number;
  /** Tells it apart from the other numbers of its axis. */
  name: string;
};

/** From the first grid to the numbers on its right. */
const BESIDE = 14;

/** One of the second grid's numbers, below or to the right of the first. */
export function OverlayNumber({
  axis,
  at,
  text,
  color,
  type: { fontSize, drop },
  width,
  name,
}: Readonly<Props>): ReactNode {
  const { y, maxLines } = LABEL_ROOMS.number;
  const isAcross = axis === "x";
  const { left, top, size, unit } = GRID;
  const baseline = isAcross
    ? y + drop
    : top + at * unit + DIGIT_MIDDLE * fontSize;
  return (
    <LabelInRoom
      {...{ text, color, fontSize, width, maxLines }}
      x={isAcross ? left.source + at * unit : left.source + size + BESIDE}
      y={baseline}
      bottom={baseline + fontSize}
      anchor={isAcross ? "middle" : "start"}
      fit={{ slotId: `overlay.${axis}.${name}`, fieldPath: ["transform"] }}
    />
  );
}
