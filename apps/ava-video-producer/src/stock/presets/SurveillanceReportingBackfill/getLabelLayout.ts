import { getRoomyLabelSlot } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { LabelRoom } from "../../primitives/LabelInRoom/getRoomyLabelSlot";

/**
 * A label on the lines that `LabelInRoom` paints it on, with the letter
 * spacing and the line height it has room for. Use it when something else is
 * placed by a label, for example a title under names of several lines.
 * Undefined when the label has no room.
 */
export function getLabelLayout({
  role,
  ...room
}: Readonly<Omit<LabelRoom, "fit"> & { role: ResolvedTypeStyle }>):
  | StockTextLayout
  | undefined {
  const { bottom } = room;
  const slot = getSlotWithRoomForSpacing({
    bottom,
    slot: getRoomyLabelSlot({
      ...room,
      role,
      item: "backfill-label",
      fit: { slotId: "backfill-label", fieldPath: [] },
    }),
  });
  const measured = getTextFitInsideOwnBounds({
    ...slot,
    role: getTypeStyleWithRoom({ slot, bottom }),
  });
  return measured.ok ? measured.value : undefined;
}
