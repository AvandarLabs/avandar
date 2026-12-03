import { getReportThemeMetrics } from "../ReportPageBindTextGeometry";
import { getReportHeaderSlots } from "./getReportHeaderSlots";
import { getReportSectionSlots } from "./getReportSectionSlots";
import { getReportTraySlot } from "./getReportTraySlot";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReportPageBind.schema";

/**
 * Declares every painted text slot for `report-page-bind` across header,
 * ordered section pages, conditional page numbers, and destination tray.
 *
 * Consumed by `reportPageBindContract` for Node preflight and checked SVG
 * rendering.
 */
export function getReportPageBindTextSlots(
  options: Readonly<{ input: Input; theme: ResolvedVideoTheme }>,
): TextSlot[] {
  const { input, theme } = options;
  const metrics = getReportThemeMetrics(theme);
  return [
    ...getReportHeaderSlots(input, theme),
    ...getReportSectionSlots(input, theme, metrics),
    getReportTraySlot(input, theme),
  ];
}
