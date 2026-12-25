import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { LabelCard } from "../../primitives/RoomyLabel/useCardInk";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  /** The place of the paper among its kind, from 0. */
  index: number;
  /** The middle of the paper. */
  x: number;
  y: number;
  type: RoomyType;
  fit: TextFitHint;
  /** The paper it stands on, or none when it stands over it. */
  card?: LabelCard;
};

const WIDTH = 36;
const DEPTH = 4;

/** The number of a sheet or a task, centered on its paper. */
export function PaperNumber({
  index,
  x,
  y,
  type,
  fit,
  card,
}: Readonly<Props>): ReactNode {
  return (
    <LabelInRoom
      {...{ x, y, fit }}
      text={String(index + 1)}
      width={WIDTH}
      fontSize={type.fontSize}
      maxLines={1}
      bottom={y + DEPTH}
      anchor="middle"
      color={useCardInk(card)}
    />
  );
}
