import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  REPORT_ACCENT_BAR_BOTTOM,
  REPORT_ACCENT_BAR_TOP,
  REPORT_TRAY_TOP,
  REPORT_UNIT_HALF_STROKE,
  createReportBounds,
  getReportPagePoseFromTheme,
  getReportPaperSize,
  getReportSectionRevealFromTheme,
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

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});
const TRAY_COEXIST_FRAMES = Array.from({ length: 75 }, (_unused, offset) => {
  return 105 + offset;
});

function _getVisibleSectionPoses(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  index: number,
  requiresMargins: boolean,
): ReportPagePose[] {
  return LOOP_FRAMES.flatMap((frame) => {
    if (getReportSectionRevealFromTheme(theme, index, frame) <= 0) {
      return [];
    }
    const pose = getReportPagePoseFromTheme(input, theme, index, frame);
    return requiresMargins && pose.margins <= 0 ? [] : [pose];
  });
}

/** Computes cross-frame canvas bounds in settled section coordinates. */
export function getReportSectionCanvasBounds(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  index: number,
  settled: Readonly<ReportPagePose>,
): StockTextRectangle {
  const poses = _getVisibleSectionPoses(input, theme, index, false);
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
    const coexisting = LOOP_FRAMES.filter((frame) => {
      return (
        getReportSectionRevealFromTheme(theme, index, frame) > 0 &&
        getReportSectionRevealFromTheme(theme, index + 1, frame) > 0
      );
    });
    const nextCoverOffset = Math.min(
      ...coexisting.map((frame) => {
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

type SectionPaperEdges = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

/** Options for computing bounded section slot geometry across all poses. */
export type ReportSectionSlotBoundsOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  index: number;
  slot: TextSlot;
  settled: Readonly<ReportPagePose>;
  canvasBounds: StockTextRectangle;
  externalBottom: number;
  metrics: ReportThemeMetrics;
  sideOfBar: "left" | "right";
};

function _getPaperBoundsAcrossVisibleMargins(
  slot: TextSlot,
  poses: readonly ReportPagePose[],
  settled: Readonly<ReportPagePose>,
  chipRadius: number,
): SectionPaperEdges {
  const effectivePoses: readonly ReportPagePose[] =
    poses.length > 0 ? poses : [settled];
  const paperTop = settled.y - 8;
  const initial: SectionPaperEdges = {
    left: Number.NEGATIVE_INFINITY,
    top: paperTop + REPORT_UNIT_HALF_STROKE,
    right: Number.POSITIVE_INFINITY,
    bottom: Number.POSITIVE_INFINITY,
  };
  return effectivePoses.reduce<SectionPaperEdges>((current, pose) => {
    const { width, height } = getReportPaperSize(pose.margins);
    const inset = getRoundedRectInsetFromTextSlot({
      slot,
      width,
      height,
      radius: chipRadius,
      stroke: REPORT_UNIT_HALF_STROKE,
      top: paperTop,
    });
    const leftEdge = settled.x - 16 + REPORT_UNIT_HALF_STROKE + inset;
    const rightEdge = settled.x - 16 + width - REPORT_UNIT_HALF_STROKE - inset;
    return {
      left: Math.max(current.left, leftEdge),
      top: current.top,
      right: Math.min(current.right, rightEdge),
      bottom: Math.min(
        current.bottom,
        paperTop + height - REPORT_UNIT_HALF_STROKE,
      ),
    };
  }, initial);
}

/**
 * Computes available bounds for one section text slot against growing and
 * settled `PagePaper` corners, the vertical accent bar, external lower cover,
 * and cross-frame canvas edges.
 */
export function getReportSectionSlotBounds(
  options: Readonly<ReportSectionSlotBoundsOptions>,
): StockTextRectangle {
  const { input, theme, index, slot, settled, metrics, sideOfBar } = options;
  const poses = _getVisibleSectionPoses(
    input,
    theme,
    index,
    sideOfBar === "left",
  );
  const paper = _getPaperBoundsAcrossVisibleMargins(
    slot,
    poses,
    settled,
    metrics.chipRadius,
  );
  const hitsBar = _overlapsAccentBarVertically(slot, settled.y);
  const left =
    hitsBar && sideOfBar === "right"
      ? Math.max(paper.left, settled.x + metrics.barHalf)
      : paper.left;
  const right =
    hitsBar && sideOfBar === "left"
      ? Math.min(paper.right, settled.x - metrics.barHalf)
      : paper.right;
  return getIntersectedStockBounds(
    createReportBounds({
      left,
      top: paper.top,
      right,
      bottom: Math.min(paper.bottom, options.externalBottom),
    }),
    options.canvasBounds,
  );
}
