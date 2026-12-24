import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import type { LabelRoom } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

/** One label of the scene, with the room it has and the field it shows. */
export type ServiceLabelRoom = LabelRoom & {
  x: number;
  anchor?: "start" | "middle";
  fit: TextFitHint;
};

type Props = {
  /** The step of the type scale these labels stand for. */
  step: "xs" | "3xs";
  labels: readonly ServiceLabelRoom[];
};

/**
 * Labels of one kind, all at one size: the theme's own, as far as the longest
 * of them has room for it.
 */
export function ServiceLabels({ step, labels }: Readonly<Props>): ReactNode {
  const { fontSize, drop } = useRoomyType({ step, rooms: labels });
  return labels.map(({ y, ...label }) => {
    return (
      <LabelInRoom
        key={label.fit.slotId}
        {...label}
        y={y + drop}
        fontSize={fontSize}
      />
    );
  });
}
