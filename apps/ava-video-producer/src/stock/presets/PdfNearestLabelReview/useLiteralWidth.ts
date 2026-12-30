import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** How wide exact data is painted, as a share of its font size. */
export function useLiteralWidth(text: string): number {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const { fontSize } = theme.semantic.text.graphic.data;
  const measured = getTextFitInsideOwnBounds(
    getLiteralDataTextSlot({
      ...{ theme, text, x: 0, y: fontSize },
      width: STOCK_TEXT_CANVAS.width,
      item: "pdf-nearest-label-review",
      slotId: "figure.width",
      fieldPath: ["figure", "text"],
    }),
  );
  return measured.ok
    ? getPaintedWidthFromLayout(measured.value) / fontSize
    : Infinity;
}
