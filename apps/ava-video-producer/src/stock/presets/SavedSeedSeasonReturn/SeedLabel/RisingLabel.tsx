import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getLabelRise } from "./getLabelRise";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { MovableRoom } from "./getMovableLabelLayout";
import type { ReactNode } from "react";

type Props = {
  text: string;
  x: number;
  /** The baseline of its last line. */
  baseline: number;
  room: MovableRoom;
  type: RoomyType;
  fit: TextFitHint;
  color?: string;
};

/** A label that stands right over something. More lines make it grow upward. */
export function RisingLabel({
  text,
  x,
  baseline,
  room,
  type,
  ...paint
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const y = baseline - getLabelRise({ texts: [text], room, type, role });
  const { height, ...column } = room;
  return (
    <LabelInRoom
      {...column}
      {...paint}
      {...{ text, x, y }}
      fontSize={type.fontSize}
      bottom={y + height}
    />
  );
}
