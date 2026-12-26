import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { useLabelInRoom } from "../../../primitives/LabelInRoom/useLabelInRoom";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { CARD, CARD_PADDING } from "../draftLayoutHelpers";
import { CARD_TEXT_WIDTH } from "../useDraftType";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { CardRoom, Point } from "../draftLayoutHelpers";
import type { ReactNode } from "react";

/**
 * Some words on a card. They are measured where they stand on the stage and
 * painted from the corner of their card.
 */
export function CardLabel({
  room,
  place,
  isCentered,
  fit,
}: Readonly<{
  room: CardRoom;
  /** The upper left corner of the card. */
  place: Point;
  isCentered: boolean;
  fit: TextFitHint;
}>): ReactNode {
  const color = useCardInk("surface");
  const x = isCentered ? CARD.width / 2 : CARD_PADDING;
  const fitted = useLabelInRoom({
    ...room,
    x: place.x + x,
    y: place.y + room.y,
    bottom: place.y + room.bottom,
    width: CARD_TEXT_WIDTH,
    anchor: isCentered ? "middle" : "start",
    fit,
  });
  return <PaintedFitText {...{ fitted, color }} position={{ x, y: room.y }} />;
}
