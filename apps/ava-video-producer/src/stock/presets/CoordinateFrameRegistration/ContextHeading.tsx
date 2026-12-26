import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LABEL_ROOMS } from "./labelRooms.constants";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = { x: number; text: string; type: RoomyType };

const FIT = { slotId: "copy.context", fieldPath: ["copy", "context"] };

/**
 * What the example is about. Its lines move together as far as the headings
 * under it need. A theme that sets lines so far apart that they would leave
 * the canvas is refused instead, and the refusal names this heading.
 */
export function ContextHeading({ x, text, type }: Readonly<Props>): ReactNode {
  const { lineHeight = 1 } =
    GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { y, width, maxLines } = LABEL_ROOMS.context;
  const lowest = y + (maxLines - 1) * type.fontSize * lineHeight;
  return lowest <= STOCK_TEXT_CANVAS.height ? (
    <RoomyLabel {...{ ...LABEL_ROOMS.context, x, text, type }} fit={FIT} />
  ) : (
    <LabelSlots
      fits={[FIT]}
      labels={[[text, x, y, width, type.fontSize, maxLines]]}
    />
  );
}
