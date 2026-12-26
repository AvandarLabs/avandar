import {
  getRoomyLabelSlot,
  type LabelRoom,
} from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getTypeStyleWithRoom } from "../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSlotWithRoomyTracking } from "./getSlotWithRoomyTracking";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** The type size of every word in the picture. */
const TYPE_SIZE = 12;

/**
 * Measures a caption, a heading or a name on up to three lines, for
 * `PaintedFitText`. Words keep the theme's letter spacing and line height as
 * long as both leave them inside their room. Undefined when preflight has
 * recorded that they do not fit.
 */
export function useCustodyLabel(
  label: Readonly<Omit<LabelRoom, "fontSize" | "maxLines">>,
): StockTextLayout | undefined {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const collector = useTextFitCollector();
  const { bottom, width } = label;
  const slot = getSlotWithRoomyTracking({
    slot: getRoomyLabelSlot({
      ...label,
      fontSize: TYPE_SIZE,
      maxLines: 3,
      role: data,
      item: collector?.item ?? "cold-chain-custody",
    }),
    room: { width, bottom },
  });
  const role = getTypeStyleWithRoom({ slot, bottom });
  return measureSlotForPaint({ collector, slot: { ...slot, role } });
}
