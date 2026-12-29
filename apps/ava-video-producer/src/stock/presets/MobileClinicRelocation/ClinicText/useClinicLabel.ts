import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getClinicSlotFromRoom } from "./getClinicSlotFromRoom";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { LabelRoom } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";

/**
 * Measures words in the room they have, to be painted with `PaintedFitText`.
 * Undefined when preflight has recorded that they do not fit.
 */
export function useClinicLabel(
  room: Readonly<LabelRoom>,
): StockTextLayout | undefined {
  const { data: role } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const collector = useTextFitCollector();
  const item = collector?.item ?? "stock-graphic";
  return measureSlotForPaint({
    collector,
    slot: getClinicSlotFromRoom({ room, role, item }),
  });
}
