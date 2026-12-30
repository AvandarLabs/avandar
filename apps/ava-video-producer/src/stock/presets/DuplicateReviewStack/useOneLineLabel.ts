import {
  getRoomyLabelSlot,
  type LabelRoom,
} from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** The room of a label that has a single line. */
export type OneLineRoom = Omit<LabelRoom, "bottom" | "maxLines">;

/**
 * Measures a label on its only line. Letters that a theme sets apart move
 * closer until the line fits its width. For that the label is tried with a
 * second line that has no room, away from the box it has to stay in, because
 * a line that is too long cannot be measured. Drawn by `OneLineLabel`.
 */
export function useOneLineLabel(
  room: Readonly<OneLineRoom>,
): StockTextLayout | undefined {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const collector = useTextFitCollector();
  const bottom = room.y;
  const slot = getRoomyLabelSlot({
    ...room,
    bottom,
    maxLines: 1,
    role: data,
    item: collector?.item ?? "duplicate-review-stack",
  });
  const { role } = getSlotWithRoomForSpacing({
    bottom,
    slot: { ...slot, maxLines: 2, availableBounds: undefined },
  });
  return measureSlotForPaint({ collector, slot: { ...slot, role } });
}
