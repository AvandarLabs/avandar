import { Motion } from "../../../motion";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { getReportPageGeometryFromInputAndFrame } from "./getReportPageGeometryFromInputAndFrame";

/** Shared margin width for ReportHeaderPaper and PagePaper. */
export function getReportPaperWidth(margins: number): number {
  return Motion.mix({ t: margins, from: 740, to: 800 });
}

/** Local rectangle for PagePaper, ReportSectionLabel and ReportPageNumber. */
export function getReportPagePaper(margins: number): StockTextRectangle {
  return {
    x: -16,
    y: -8,
    width: getReportPaperWidth(margins),
    height: Motion.mix({ t: margins, from: 86, to: 136 }),
  };
}

/** Selects the paper margin pose checked by the header and page copy. */
export function getReportFitMargins(
  pose: ReturnType<typeof getReportPageGeometryFromInputAndFrame>,
): number {
  // Stationary copy uses the settled paper while its margins grow.
  return pose.isTravelling ? pose.margins : 1;
}
