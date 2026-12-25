import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FIGURES_WIDTH, getLineRole } from "./getLineRole";
import { SPINE_CHIPS } from "./spineLayout.constants";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";

type ChipPlace = {
  /** The width of the chip around its number as it is painted. */
  width: number;
  /** Its left edge where it stands at its row. */
  atRow: number;
};

/** Gives the width of any number's chip, and where it stands at its row. */
export function useChipPlaces(
  fontSize: RoomyType["fontSize"],
): (text: string) => ChipPlace {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const { inset, left, right, room } = SPINE_CHIPS;
  return (text) => {
    const line = { text, fontSize, width: FIGURES_WIDTH };
    const role = getLineRole({ ...line, role: data, room });
    const layout = getRoomyLabelLayout({ ...line, role, maxLines: 1 });
    const painted = layout ? getPaintedWidthFromLayout(layout) : room;
    const width = painted + 2 * inset;
    return { width, atRow: Math.max(left, right - width) };
  };
}
