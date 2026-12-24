import { LabelInRoom } from "../LabelInRoom/LabelInRoom";
import { useCardInk } from "./useCardInk";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { LabelRoom, RoomyType } from "./getRoomyTypeFromRooms";
import type { LabelCard } from "./useCardInk";
import type { ReactNode } from "react";

type Props = LabelRoom & {
  x: number;
  type: RoomyType;
  fit: TextFitHint;
  /** The card it stands on, or none when it stands on the stage. */
  card?: LabelCard;
};

/** A label at the size its group of labels has room for. */
export function RoomyLabel({
  type: { fontSize, drop },
  y,
  card,
  ...label
}: Readonly<Props>): ReactNode {
  const color = useCardInk(card);
  return <LabelInRoom {...label} {...{ color, fontSize }} y={y + drop} />;
}
