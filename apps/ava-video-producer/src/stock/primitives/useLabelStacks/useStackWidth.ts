import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPaintedWidthFromLayout } from "../LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../RoomyLabel/roomyLabelHelpers";
import type { LabelStackRoom } from "./getLabelStackRooms/getLabelStackRooms";

/**
 * Measures how wide a label is painted in its room, for what stands right
 * after it. A label that cannot be measured takes its whole room.
 */
export function useStackWidth(): (
  options: Readonly<{ text: string; room: LabelStackRoom }>,
) => number {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  return ({ text, room: { width, fontSize } }) => {
    const layout = getRoomyLabelLayout({ text, role, width, fontSize });
    return layout ? Math.min(width, getPaintedWidthFromLayout(layout)) : width;
  };
}
