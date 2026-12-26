import { getTextLinesFromLayout } from "../../primitives/FitText/wrapTextToLines";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import {
  getRoomyLabelLayout,
  getRoomySizes,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";

/** The sizes of the theme for a number that is to be read first. */
export function useNumberSizes(): FitTextSize[] {
  return getRoomySizes(GraphicThemeHooks.useGraphicFontSize("6xl"));
}

/** The largest of those sizes at which all of some texts keep to one line. */
export function useNumberSize({
  texts,
  width,
}: Readonly<{ texts: readonly string[]; width: number }>): FitTextSize {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const sizes = useNumberSizes();
  const isFitting = (fontSize: FitTextSize): boolean => {
    return texts.every((text) => {
      const layout = getRoomyLabelLayout({ text, width, role, fontSize });
      return (
        layout !== undefined &&
        getTextLinesFromLayout(layout).length === 1 &&
        getPaintedWidthFromLayout(layout) <= width
      );
    });
  };
  return sizes.find(isFitting) ?? sizes[sizes.length - 1];
}
