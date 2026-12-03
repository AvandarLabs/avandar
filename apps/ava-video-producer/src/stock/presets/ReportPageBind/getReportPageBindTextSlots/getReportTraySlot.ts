import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  REPORT_ITEM,
  REPORT_TRAY_TOP,
  REPORT_UNIT_HALF_STROKE,
  createReportBounds,
  createReportNeighbor,
  getReportSlotDiagnostic,
} from "../ReportPageBindTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReportPageBind.schema";

/**
 * Declares the centered `destinationLabel` slot inside the receiving tray for
 * `getReportPageBindTextSlots`.
 */
export function getReportTraySlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const trayInterior = getIntersectedStockBounds(
    createReportBounds({
      left: 64 + REPORT_UNIT_HALF_STROKE,
      top: REPORT_TRAY_TOP + REPORT_UNIT_HALF_STROKE,
      right: 896 - REPORT_UNIT_HALF_STROKE,
      bottom: REPORT_TRAY_TOP + 34 - REPORT_UNIT_HALF_STROKE,
    }),
    STOCK_TEXT_CANVAS,
  );
  const diagnostic = getReportSlotDiagnostic({
    theme,
    shapeNeighbor: createReportNeighbor(
      "destinationTray.frame",
      "sketch.shape",
    ),
  });
  return {
    ...getStockLabelSlot(
      theme,
      REPORT_ITEM,
      ["destinationLabel"],
      input.destinationLabel,
      480,
      566,
      720,
      14,
      1,
    ),
    anchor: "middle",
    availableBounds: trayInterior,
    ...diagnostic,
  };
}
