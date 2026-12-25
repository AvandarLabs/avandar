import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<ComponentProps<typeof LabelInRoom>, "fontSize"> & {
  type: RoomyType;
};

/** A label at the size of its group. `y` is its baseline at the usual size. */
export function SceneLabel({
  type: { fontSize, drop },
  y,
  ...label
}: Readonly<Props>): ReactNode {
  return <LabelInRoom {...label} fontSize={fontSize} y={y + drop} />;
}
