import { getRoomyLabelSlot } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { LabelRoom } from "../../primitives/LabelInRoom/getRoomyLabelSlot";

/**
 * A label on the lines that `LabelInRoom` paints it on, with the letter
 * spacing and line height it has room for. Undefined when it has no room.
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
      item: "cluster-label",
      fit: { slotId: "cluster-label", fieldPath: [] },
    }),
  });
  const measured = getTextFitInsideOwnBounds({
    ...slot,
    role: getTypeStyleWithRoom({ slot, bottom }),
  });
  return measured.ok ? measured.value : undefined;
}
