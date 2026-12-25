import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { useLabelInRoom } from "../../../primitives/LabelInRoom/useLabelInRoom";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import type {
  LabelRoom,
  RoomyType,
} from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { LabelCard } from "../../../primitives/RoomyLabel/useCardInk";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  /** The label's room, from the upper left corner of its card. */
  room: LabelRoom & { x: number };
  /** Where the card is on the stage. */
  pose: { x: number; y: number };
  type: RoomyType;
  card: LabelCard;
  fit: TextFitHint;
};

/** Checks a moving card's words where they are and paints them on the card. */
export function PlannerCardLabel({
  room: { x, y, bottom, ...label },
  pose,
  type: { fontSize, drop },
  card,
  fit,
}: Readonly<Props>): ReactNode {
  const color = useCardInk(card);
  const fitted = useLabelInRoom({
    ...label,
    ...{ fontSize, fit },
    x: pose.x + x,
    y: pose.y + y + drop,
    bottom: pose.y + bottom,
  });
  return (
    <PaintedFitText
      fitted={fitted}
      position={{ x, y: y + drop }}
      color={color}
    />
  );
}
