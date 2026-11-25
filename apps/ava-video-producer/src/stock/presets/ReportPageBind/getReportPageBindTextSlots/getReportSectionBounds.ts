import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  REPORT_ACCENT_BAR_BOTTOM,
  REPORT_ACCENT_BAR_TOP,
  REPORT_PAPER_HEIGHT,
  REPORT_PAPER_WIDTH,
  REPORT_TRAY_TOP,
  REPORT_UNIT_HALF_STROKE,
  createReportBounds,
  getReportPagePoseFromTheme,
  getReportVerticalBands,
  type ReportPagePose,
  type ReportThemeMetrics,
} from "../ReportPageBindTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReportPageBind.schema";

const SECTION_VISIBLE_FRAMES = Array.from(
  { length: 168 },
  (_unused, offset) => {
    return 12 + offset;
  },
);
const TRAY_COEXIST_FRAMES = Array.from({ length: 75 }, (_unused, offset) => {
  return 105 + offset;
});

/** Computes cross-frame canvas bounds in settled section coordinates. */
export function getReportSectionCanvasBounds(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  index: number,
  settled: Readonly<ReportPagePose>,
): StockTextRectangle {
  const poses = SECTION_VISIBLE_FRAMES.map((frame) => {
    return getReportPagePoseFromTheme(input, theme, index, frame);
  });
  return createReportBounds({
    left: Math.max(
      0,
      ...poses.map((pose) => {
        return -(pose.x - settled.x);
      }),
    ),
    top: Math.max(
      0,
      ...poses.map((pose) => {
        return -(pose.y - settled.y);
      }),
    ),
    right: Math.min(
      960,
      ...poses.map((pose) => {
        return 960 - (pose.x - settled.x);
      }),
    ),
    bottom: Math.min(
      600,
      ...poses.map((pose) => {
        return 600 - (pose.y - settled.y);
      }),
    ),
  });
}

/**
 * Computes the lower y-limit imposed by the following section's opaque paper or
 * the destination tray across all coexisting frames.
 */
export function getReportSectionExternalBottom(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  index: number,
  settled: Readonly<ReportPagePose>,
): number {
  const isLast = index === input.sections.length - 1;
  if (!isLast) {
    const nextCoverOffset = Math.min(
      ...SECTION_VISIBLE_FRAMES.map((frame) => {
        const current = getReportPagePoseFromTheme(input, theme, index, frame);
        const following = getReportPagePoseFromTheme(
          input,
          theme,
          index + 1,
          frame,
        );
        return following.y - current.y - 8 - REPORT_UNIT_HALF_STROKE;
      }),
    );
    return settled.y + nextCoverOffset;
  }
  const trayOffset = Math.min(
    ...TRAY_COEXIST_FRAMES.map((frame) => {
      const current = getReportPagePoseFromTheme(input, theme, index, frame);
      return REPORT_TRAY_TOP - REPORT_UNIT_HALF_STROKE - current.y;
    }),
  );
  return settled.y + trayOffset;
}

function _overlapsAccentBarVertically(
  slot: TextSlot,
  settledY: number,
): boolean {
  const barTop = settledY + REPORT_ACCENT_BAR_TOP;
  const barBottom = settledY + REPORT_ACCENT_BAR_BOTTOM;
  return getReportVerticalBands(slot).some((band) => {
    return band.yMax > barTop && band.yMin < barBottom;
  });
}

/**
 * Computes available bounds for one section text slot against settled
 * `PagePaper` corners, the vertical accent bar, external lower cover, and
 * cross-frame canvas edges.
 */
export function getReportSectionSlotBounds(options: {
  slot: TextSlot;
  settled: Readonly<ReportPagePose>;
  canvasBounds: StockTextRectangle;
  externalBottom: number;
  metrics: ReportThemeMetrics;
  sideOfBar: "left" | "right";
}): StockTextRectangle {
  const { slot, settled, canvasBounds, externalBottom, metrics, sideOfBar } =
    options;
  const paperTop = settled.y - 8;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: REPORT_PAPER_WIDTH,
    height: REPORT_PAPER_HEIGHT,
    radius: metrics.chipRadius,
    stroke: REPORT_UNIT_HALF_STROKE,
    top: paperTop,
  });
  const baseLeft = settled.x - 16 + REPORT_UNIT_HALF_STROKE + inset;
  const baseRight =
    settled.x - 16 + REPORT_PAPER_WIDTH - REPORT_UNIT_HALF_STROKE - inset;
  const hitsBar = _overlapsAccentBarVertically(slot, settled.y);
  const left =
    hitsBar && sideOfBar === "right"
      ? Math.max(baseLeft, settled.x + metrics.barHalf)
      : baseLeft;
  const right =
    hitsBar && sideOfBar === "left"
      ? Math.min(baseRight, settled.x - metrics.barHalf)
      : baseRight;
  const bottom = Math.min(
    paperTop + REPORT_PAPER_HEIGHT - REPORT_UNIT_HALF_STROKE,
    externalBottom,
  );
  return getIntersectedStockBounds(
    createReportBounds({
      left,
      top: paperTop + REPORT_UNIT_HALF_STROKE,
      right,
      bottom,
    }),
    canvasBounds,
  );
}
