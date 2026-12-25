import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import type {
  LabelRoom,
  RoomyType,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { LabelCard } from "../../primitives/RoomyLabel/useCardInk";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = LabelRoom & {
  x: number;
  type: RoomyType;
  fit: TextFitHint;
  anchor?: "start" | "middle" | "end";
  /** Where its lines are centered. Otherwise they end at the bottom. */
  middle?: number;
  /** The card it stands on, or none when it stands on the stage. */
  card?: LabelCard;
};

/** How high capitals stand over their baseline, as a part of the type size. */
const CAPITALS = 0.72;

/**
 * A label on the bottom of its room or around a height, however many lines it
 * needs. A `RoomyLabel` starts at the top instead.
 */
export function PlacedLabel({
  type: { fontSize, drop },
  y: usualY,
  middle,
  card,
  ...room
}: Readonly<Props>): ReactNode {
  const y = usualY + drop;
  const color = useCardInk(card);
  const fitted = useLabelInRoom({ ...room, y, fontSize });
  if (!fitted) {
    return null;
  }
  const lowest = y + getLastBaselineRise(fitted);
  const free = room.bottom - lowest - getLastLineDepthFromLayout(fitted);
  const center = (y - CAPITALS * fontSize + lowest) / 2;
  const shift = middle === undefined ? free : Math.min(middle - center, free);
  return (
    <PaintedFitText
      fitted={fitted}
      position={{ x: room.x, y: y + shift }}
      color={color}
    />
  );
}
