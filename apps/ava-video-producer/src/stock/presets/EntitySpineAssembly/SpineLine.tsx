import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getRoomyLabelSlot } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getLineRole } from "./getLineRole";
import type { RoomyType } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { LabelCard } from "../../primitives/RoomyLabel/useCardInk";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  x: number;
  /** The baseline. */
  y: number;
  /** The width the line is measured in. */
  width: number;
  /** The width it has room for as it is painted. */
  room: number;
  fontSize: RoomyType["fontSize"];
  /** The card it stands on, or none when it stands on the stage. */
  card?: LabelCard;
  fit: TextFitHint;
};

/** A text on one line, whole and inside its room in any theme. */
export function SpineLine({ card, room, ...line }: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const color = useCardInk(card);
  const { text, fontSize, width, y } = line;
  const slot = getRoomyLabelSlot({
    ...line,
    maxLines: 1,
    bottom: y,
    role: getLineRole({ role: data, text, fontSize, width, room }),
    item: collector?.item ?? "stock-graphic",
  });
  const fitted = measureSlotForPaint({ collector, slot });
  return <PaintedFitText fitted={fitted} color={color} />;
}
