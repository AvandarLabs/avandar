import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD } from "../recognitionLayout.constants";
import type {
  LabelRoom,
  RoomyType,
} from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";

/** The tab on top of a card, as large as the name on it. */
export type MakerTab = {
  top: number;
  width: number;
  room: LabelRoom;
  type: RoomyType;
};

/** Where a tab starts on its card, and how far its name is from its edges. */
export const TAB: {
  /** From the card's left edge to the tab's. */
  inset: number;
  /** From either side of the tab to the name. */
  padding: number;
} = { inset: 8, padding: 8 };
const NAME = { width: 130, maxLines: 3 };
/** From a tab's top to the first baseline, and from the last one down. */
const RISE = 16;
const DEPTH = 7;
/** The highest a tab may stand, so the title over it keeps its room. */
const HIGHEST = 206;

/** Measures the maker's name, which decides how large its tab is. */
export function useMakerTab(name: string): MakerTab {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const bottom = CARD.top - 4;
  const type = useRoomyType({
    step: "xs",
    rooms: [{ ...NAME, text: name, y: HIGHEST + RISE, bottom }],
  });
  const layout = getRoomyLabelLayout({
    ...NAME,
    text: name,
    role,
    fontSize: type.fontSize,
  });
  const rise = layout ? getLastBaselineRise(layout) : 0;
  // A name on several lines has the whole column.
  const width =
    layout && rise === 0 ? getPaintedWidthFromLayout(layout) : NAME.width;
  const y = Math.max(HIGHEST + RISE, CARD.top - DEPTH - rise - type.drop);
  return {
    top: y - RISE,
    width: Math.min(width, NAME.width) + 2 * TAB.padding,
    room: { ...NAME, text: name, y, bottom },
    type,
  };
}
