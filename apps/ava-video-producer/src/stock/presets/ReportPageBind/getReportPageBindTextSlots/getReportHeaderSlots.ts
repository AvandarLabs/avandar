import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  REPORT_ITEM,
  REPORT_UNIT_HALF_STROKE,
  createReportBounds,
  createReportNeighbor,
  getReportHeaderOpacityFromTheme,
  getReportPagePoseFromTheme,
  getReportPaperSize,
  getReportSlotDiagnostic,
} from "../ReportPageBindTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReportPageBind.schema";

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getVisibleHeaderPoses(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): Array<{ x: number; y: number; margins: number }> {
  return LOOP_FRAMES.flatMap((frame) => {
    return getReportHeaderOpacityFromTheme(theme, frame) > 0
      ? [getReportPagePoseFromTheme(input, theme, 0, frame)]
      : [];
  });
}

function _getHeaderPaperAndCanvasBounds(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  settledX: number,
): StockTextRectangle {
  const poses = _getVisibleHeaderPoses(input, theme);
  const minPaperWidth = Math.min(
    ...poses.map((pose) => {
      return getReportPaperSize(pose.margins).width;
    }),
  );
  const minPaperBottom = Math.min(
    ...poses.map((pose) => {
      return pose.y - 8 - REPORT_UNIT_HALF_STROKE;
    }),
  );
  const canvasLeft = Math.max(
    0,
    ...poses.map((pose) => {
      return -(pose.x - settledX);
    }),
  );
  const canvasRight = Math.min(
    960,
    ...poses.map((pose) => {
      return 960 - (pose.x - settledX);
    }),
  );
  const paperBounds = createReportBounds({
    left: settledX - 16 + REPORT_UNIT_HALF_STROKE,
    top: 14 + REPORT_UNIT_HALF_STROKE,
    right: settledX - 16 + minPaperWidth - REPORT_UNIT_HALF_STROKE,
    bottom: minPaperBottom,
  });
  return getIntersectedStockBounds(
    paperBounds,
    createReportBounds({
      left: canvasLeft,
      top: 0,
      right: canvasRight,
      bottom: 600,
    }),
  );
}

function _createRawHeaderSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  settledX: number,
  bounds: StockTextRectangle,
  diagnostic: ReturnType<typeof getReportSlotDiagnostic>,
): WrappedTextSlot[] {
  const shared = { availableBounds: bounds, ...diagnostic };
  const specs: ReadonlyArray<
    readonly [string, string, number, number, number, 14 | 24, number]
  > = [
    ["reportTitle", input.reportTitle, settledX, 44, 770, 24, 2],
    ["byline", input.byline, settledX, 106, 620, 14, 1],
    ["formatLabel", input.formatLabel, settledX + 768, 106, 220, 14, 1],
  ];
  return specs.map(([key, text, x, y, width, size, maxLines]) => {
    const base = getStockLabelSlot(
      theme,
      REPORT_ITEM,
      [key],
      text,
      x,
      y,
      width,
      size,
      maxLines,
    );
    return key === "formatLabel"
      ? { ...base, anchor: "end", ...shared }
      : { ...base, ...shared };
  });
}

/**
 * Declares `reportTitle`, `byline`, and `formatLabel` slots for
 * `getReportPageBindTextSlots` with settled header paper, cross-frame canvas
 * bounds, and transitive clearance across optional `byline`.
 */
export function getReportHeaderSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const settled = getReportPagePoseFromTheme(input, theme, 0, 179);
  const bounds = _getHeaderPaperAndCanvasBounds(input, theme, settled.x);
  const diagnostic = getReportSlotDiagnostic({
    theme,
    boxNeighbor: createReportNeighbor("reportHeader.paper", "sketch.box"),
    motionNeighbor: createReportNeighbor(
      "reportHeader.bind",
      "motion.travel.easing",
    ),
  });
  const headerSlots = _createRawHeaderSlots(
    input,
    theme,
    settled.x,
    bounds,
    diagnostic,
  );
  return [
    ...withStockTextClearance(headerSlots, [
      { slotId: "reportTitle", below: ["byline", "formatLabel"] },
      { slotId: "byline", above: ["reportTitle"], right: ["formatLabel"] },
      { slotId: "formatLabel", above: ["reportTitle"], left: ["byline"] },
    ]),
  ];
}
