import { getTextLinesFromLayout } from "../../primitives/FitText/wrapTextToLines";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useNumberSizes } from "./useNumberSizes";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";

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
