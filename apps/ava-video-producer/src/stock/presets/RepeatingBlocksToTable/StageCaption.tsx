import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { Room } from "./layout/layout.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  room: Room;
  /** The step of the theme's type scale it is set in. */
  step: "xs" | "xl";
  field: "context" | "source" | "result";
};

/** Where the first line of each step stands under the top of its room. */
const RISES = { xs: 11, xl: 15 };
/** More lines than any caption has room for. */
const MOST_LINES = 8;

/** A caption at the theme's size, from the top of its room. */
export function StageCaption({
  text,
  room: { x, width, top, bottom },
  step,
  field,
}: Readonly<Props>): ReactNode {
  const room = {
    ...{ text, width, bottom },
    maxLines: MOST_LINES,
    y: top + RISES[step],
  };
  const type = useRoomyType({ step, rooms: [room] });
  const fit = { slotId: `copy.${field}`, fieldPath: ["copy", field] };
  return <RoomyLabel {...{ ...room, x, type, fit }} />;
}
