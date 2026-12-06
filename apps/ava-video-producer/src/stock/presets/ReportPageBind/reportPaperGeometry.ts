import { Motion } from "../../../motion";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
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

/**
 * Selects the margin pose checked by the header and page copy. Classic keeps
 * its historical settled-box admission as the paper travels.
 */
export function getReportFitMargins(
  pose: ReturnType<typeof getReportPageGeometryFromInputAndFrame>,
  fontId: ResolvedTypeStyle["fontId"],
): number {
  // Stationary copy uses the settled paper while its margins grow.
  return pose.isTravelling && VIDEO_FONT_REGISTRY[fontId].source === "curated"
    ? pose.margins
    : 1;
}
