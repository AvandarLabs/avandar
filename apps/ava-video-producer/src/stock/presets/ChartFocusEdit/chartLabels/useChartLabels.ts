import { getSlotWithRoomForSpacing } from "../../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "../../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getChartLabelSlot } from "./getChartLabelSlot";
import { getSizeFromRooms } from "./getSizeFromRooms";
import { getTypeStyleWithOpenLines } from "./getTypeStyleWithOpenLines";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { GetChartLabelRoom } from "./chartLabels.types";

/** The least size of a label. Smaller type is hard to read in a video. */
const LABEL_FONT_SIZE = 14;

/**
 * Measures labels that share one type size, in the theme's data type. They
 * grow with the size of that type as far as they have room. Their lines never
 * run into each other, whatever line height a theme names. A label is
 * undefined when preflight has recorded that it does not fit.
 */
export function useChartLabels({
  getRooms,
  leastSize = LABEL_FONT_SIZE,
}: Readonly<{
  getRooms: readonly GetChartLabelRoom[];
  /** For labels that are always larger than the others, such as a title. */
  leastSize?: FitTextSize;
}>): Array<StockTextLayout | undefined> {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const collector = useTextFitCollector();
  const role = getTypeStyleWithOpenLines(data);
  const fontSize = getSizeFromRooms({
    getRooms,
    role,
    themeSize: (data.fontSize * leastSize) / LABEL_FONT_SIZE,
    leastSize,
  });
  return getRooms.map((getRoom) => {
    const room = getRoom(fontSize);
    const { bottom } = room;
    const slot = getSlotWithRoomForSpacing({
      bottom,
      slot: getChartLabelSlot({ room, role, fontSize, item: collector?.item }),
    });
    return measureSlotForPaint({
      collector,
      slot: { ...slot, role: getTypeStyleWithRoom({ slot, bottom }) },
    });
  });
}
