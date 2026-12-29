import { cacheByOwnerAndContent } from "../../caching/cacheByOwnerAndContent/cacheByOwnerAndContent";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRoomyLabelSlot, type LabelRoom } from "./getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "./getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "./getTypeStyleWithRoom";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type {
  StockTextLayout,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

type RoomInput = LabelRoom & { item: string };

/**
 * The slot at the spacing and line height a label has room for. Every frame
 * asks for the same labels, so what the search found is kept.
 */
const getFittedSlot = cacheByOwnerAndContent(
  (role: ResolvedTypeStyle, { item, ...room }: RoomInput): WrappedTextSlot => {
    const { bottom } = room;
    const slot = getSlotWithRoomForSpacing({
      bottom,
      slot: getRoomyLabelSlot({ ...room, role, item }),
    });
    return { ...slot, role: getTypeStyleWithRoom({ slot, bottom }) };
  },
);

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
  const item = collector?.item ?? "stock-graphic";
  return measureSlotForPaint({
    collector,
    slot: getFittedSlot(data, { ...room, item }),
  });
}
