import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { getRoomySizes } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { COLUMN_WIDTH, ROWS, SIDES } from "../driftLayout.constants";
import { CELL_PADDING, MOST_VALUE_SIZE } from "./comparisonRows.constants";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../DocumentRegionDriftCheck.schema";

/** How wide exact data is painted, as a share of its font size. */
function _getWidthShare({
  theme,
  text,
}: Readonly<{ theme: ResolvedVideoTheme; text: string }>): number {
  const { fontSize } = theme.semantic.text.graphic.data;
  const measured = getTextFitInsideOwnBounds(
    getLiteralDataTextSlot({
      ...{ theme, text, x: 0, y: fontSize },
      width: STOCK_TEXT_CANVAS.width,
      item: "document-region-drift-check",
      slotId: "value.width",
      fieldPath: ["saved", "header"],
    }),
  );
  return measured.ok
    ? getPaintedWidthFromLayout(measured.value) / fontSize
    : Infinity;
}

/** The largest size of the theme at which all four values fit their cells. */
export function useValueSize(input: Input): FitTextSize {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const themeSize = GraphicThemeHooks.useGraphicFontSize("md");
  const sizes = getRoomySizes(Math.min(themeSize, MOST_VALUE_SIZE));
  const widest = Math.max(
    ...SIDES.flatMap((side) => {
      return ROWS.map((row) => {
        return _getWidthShare({ theme, text: input[side][row] });
      });
    }),
  );
  return (
    sizes.find((size) => {
      return widest * size <= COLUMN_WIDTH - 2 * CELL_PADDING;
    }) ?? sizes[sizes.length - 1]
  );
}
