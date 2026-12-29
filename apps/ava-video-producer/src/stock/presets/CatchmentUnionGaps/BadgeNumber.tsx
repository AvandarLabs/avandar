import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { useSpacingShift } from "../../primitives/RoomyLabel/useSpacingShift";
import { useNumberLayout } from "./useNumberLayout";
import type { ReactNode } from "react";

type Props = {
  /** The place in the input of the record that the number stands for. */
  index: number;
  x: number;
  y: number;
  /** What the number is called when it does not fit. */
  slot: string;
};

/** A number in the middle of its badge. */
export function BadgeNumber({ index, x, y, slot }: Readonly<Props>): ReactNode {
  const ink = useCardInk("copy");
  const {
    room,
    type: { fontSize, drop },
  } = useNumberLayout({ index, y });
  const shift = useSpacingShift({ room, fontSize });
  return (
    <LabelInRoom
      {...room}
      fontSize={fontSize}
      x={x + shift}
      y={room.y + drop}
      anchor="middle"
      color={ink}
      fit={{
        slotId: `households.${index}.${slot}`,
        fieldPath: ["households", index],
      }}
    />
  );
}
