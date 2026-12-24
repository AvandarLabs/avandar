import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BOXES, ONE_LINE } from "../gridPlaces.constants";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";

/** The room of the whole line under the total. */
export const READOUT_LINE = {
  /** As wide as the boxes. */
  width: BOXES.width,
  /** It never wraps. */
  maxLines: ONE_LINE,
  /** Its baseline. */
  y: 512,
  /** Where its room ends, above the list of IDs. */
  bottom: 521,
};
/** Between two words, and the least room for the waiting sign. */
const GAP = 6;
const SIGN_WIDTH = 16;

/** The size of the line, and where its words stand around the figure. */
export type ReadoutPlaces = {
  supplied: string;
  fontSize: FitTextSize;
  /** The baseline. */
  y: number;
  /** The middle of the figure. */
  middle: number;
  suppliedX: number;
};

/** Places the words so that they stand still while the figure counts up. */
export function useReadoutPlaces(numPoints: number): ReadoutPlaces {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const supplied = `/ supplied ${numPoints}`;
  const { fontSize, drop } = useRoomyType({
    step: "md",
    rooms: [{ ...READOUT_LINE, text: `Assigned ${numPoints} ${supplied}` }],
  });
  const getWidth = (text: string): number => {
    const layout = getRoomyLabelLayout({
      ...{ text, role, fontSize, width: READOUT_LINE.width },
    });
    return layout ? getPaintedWidthFromLayout(layout) : 0;
  };
  const figures = Array.from({ length: numPoints }, (_, index) => {
    return getWidth(String(index + 1));
  });
  const figureLeft = BOXES.x + getWidth("Assigned") + GAP;
  const figureWidth = Math.max(SIGN_WIDTH, ...figures);
  return {
    ...{ supplied, fontSize },
    y: READOUT_LINE.y + drop,
    middle: figureLeft + figureWidth / 2,
    suppliedX: figureLeft + figureWidth + GAP,
  };
}
