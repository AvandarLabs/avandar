import { getRoomyLabelSlot } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "../../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { LabelRoom } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";

/**
 * A label on the lines that `LabelInRoom` paints it on, to place something
 * next to it. A theme that sets its letters apart needs more lines than the
 * bare width of the words tells. Undefined when the label has no room.
 */
export function getPaintedLabelLayout({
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
      item: "painted-label",
      fit: { slotId: "painted-label", fieldPath: [] },
    }),
  });
  const measured = getTextFitInsideOwnBounds({
    ...slot,
    role: getTypeStyleWithRoom({ slot, bottom }),
  });
  return measured.ok ? measured.value : undefined;
}
