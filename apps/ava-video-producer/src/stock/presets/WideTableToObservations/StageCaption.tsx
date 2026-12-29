import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Room } from "./observationLayout/observationLayout.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  room: Room;
  /** The step of the theme's type scale it is set in. */
  step: "md" | "xl";
  fit: TextFitHint;
};

/** Where the first line of each step stands under the top of its room. */
const RISES = { md: 13, xl: 15 };
/** More lines than any caption has room for. */
const MOST_LINES = 8;

/** A line on the stage at the theme's size, from the top of its room. */
export function StageCaption({
  text,
  room: { x, width, top, bottom },
  step,
  fit,
}: Readonly<Props>): ReactNode {
  const room = {
    ...{ text, width, bottom },
    maxLines: MOST_LINES,
    y: top + RISES[step],
  };
  const type = useRoomyType({ step, rooms: [room] });
  return <RoomyLabel {...{ ...room, x, type, fit }} />;
}
