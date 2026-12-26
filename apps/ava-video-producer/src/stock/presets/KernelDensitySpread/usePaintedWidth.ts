import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import {
  getRoomyLabelLayout,
  type LabelRoom,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";

/** How wide a label is painted, the theme's letter spacing included. */
export function usePaintedWidth({
  room: { text, width },
  fontSize,
}: Readonly<{
  room: Pick<LabelRoom, "text" | "width">;
  fontSize: FitTextSize;
}>): number {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const layout = getRoomyLabelLayout({ text, width, role, fontSize });
  return layout ? Math.min(getPaintedWidthFromLayout(layout), width) : width;
}
