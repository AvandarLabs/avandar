import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getSingleLineSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { getPageRoomBottom } from "./getPageRoomBottom";
import { INK, NUMBER_SLOT_WIDTH } from "./reportScene.constants";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";

/**
 * The theme's size for page numbers, or the largest one whose widest digit
 * and line height their slot holds. Read by `getReportLayoutFromInput`.
 */
export function getPageNumberSizeFromRole({
  role,
  pageHeight,
  numPages,
}: Readonly<{
  role: ResolvedTypeStyle;
  pageHeight: number;
  numPages: number;
}>): number {
  const { fontSize } = role;
  const widths = Array.from({ length: numPages }, (_, index) => {
    const measured = getStockTextLayoutFromSlot(
      getSingleLineSlotFromHint({
        item: "report-page-bind",
        tokenPath: "text.graphic.data",
        role,
        text: String(index + 1),
        fontSize,
        x: 0,
        y: 0,
      }),
    );
    return measured.ok ? measured.value.width : fontSize;
  });
  return Math.min(
    fontSize,
    (fontSize * NUMBER_SLOT_WIDTH) / Math.max(...widths),
    getPageRoomBottom(pageHeight) / (INK.above + INK.below),
  );
}
