import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRoomyLabelSlot, type LabelRoom } from "./getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "./getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "./getTypeStyleWithRoom";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";

/**
 * Measures a label at the letter spacing and line height it has room for, as
 * `LabelInRoom` draws it. Use it with `PaintedFitText` when something depends
 * on the measured label, for example a speech bubble drawn around it.
 * Undefined when preflight has recorded that the label does not fit.
 */
export function useLabelInRoom(
  room: Readonly<LabelRoom>,
): StockTextLayout | undefined {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const collector = useTextFitCollector();
  const { bottom } = room;
  const slot = getSlotWithRoomForSpacing({
    bottom,
    slot: getRoomyLabelSlot({
      ...room,
      role: data,
      item: collector?.item ?? "stock-graphic",
    }),
  });
  const role = getTypeStyleWithRoom({ slot, bottom });
  return measureSlotForPaint({ collector, slot: { ...slot, role } });
}
