import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import {
  getRoomyLabelLayout,
  type LabelRoom,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = LabelRoom & {
  x: number;
  step: "3xs" | "xs";
  fit: TextFitHint;
};

/** From the bottom of the room to the last baseline. */
const DEPTH = 4;

/** A label at the bottom of its room, which grows upward with its lines. */
export function HeadingAbove({
  fit,
  x,
  step,
  ...room
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { fontSize, drop } = useRoomyType({ step, rooms: [room] });
  const layout = getRoomyLabelLayout({ ...room, role, fontSize });
  const rise = layout ? getLastBaselineRise(layout) : 0;
  const y = Math.max(room.y + drop, room.bottom - DEPTH - rise);
  return (
    <RoomyLabel {...{ ...room, fit, x, y }} type={{ fontSize, drop: 0 }} />
  );
}
