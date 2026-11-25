import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getStockSlotLineBounds } from "../../primitives/getStockSlotLineBounds";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getStockTextPaint } from "../../primitives/stockTextSlots";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ReportPageBind.schema";

/** Stock preset identity for Report Page Bind text slots. */
export const REPORT_ITEM = "report-page-bind";
/** Half of the literal 1 px stroke on paper and tray paths. */
export const REPORT_UNIT_HALF_STROKE = 0.5;
/** Initial width of header and section paper before margins extend. */
export const REPORT_PAPER_START_WIDTH = 740;
/** Settled width of header and section paper rectangles. */
export const REPORT_PAPER_WIDTH = 800;
/** Initial height of each section paper rectangle before margins extend. */
export const REPORT_PAPER_START_HEIGHT = 86;
/** Settled height of each section paper rectangle. */
export const REPORT_PAPER_HEIGHT = 136;
/** Local top y-coordinate of the section vertical accent bar `M0 6V108`. */
export const REPORT_ACCENT_BAR_TOP = 6;
/** Local bottom y-coordinate of the section vertical accent bar `M0 6V108`. */
export const REPORT_ACCENT_BAR_BOTTOM = 108;
/** Top y-coordinate of the destination tray path. */
export const REPORT_TRAY_TOP = 544;

/** Scaled accent-bar stroke half-width and chip corner radius from theme. */
export type ReportThemeMetrics = {
  barHalf: number;
  chipRadius: number;
};

/** 2D horizontal and vertical ink band in canvas coordinates. */
export type ReportLineBand = {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
};

/** Physical page origin and paper margin progress at one frame. */
export type ReportPagePose = {
  x: number;
  y: number;
  margins: number;
};

type ReportSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type ReportDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

/** Returns scaled accent-bar half-stroke and paper chip corner radius. */
export function getReportThemeMetrics(
  theme: ResolvedVideoTheme,
): ReportThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const hairline = scales.stroke(theme.semantic.stroke.hairline);
  const emphasis = scales.stroke(theme.semantic.stroke.emphasis);
  return {
    barHalf: Math.max(hairline, emphasis) / 2,
    chipRadius: scales.corner(theme.semantic.corner.chip),
  };
}

/** Measures non-empty 2D line bands for single-line and wrapped slots. */
export function getReportVerticalBands(slot: TextSlot): ReportLineBand[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

/** Creates a non-text neighbor identity for report-page-bind diagnostics. */
export function createReportNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: REPORT_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified travel easing diagnostics. */
export function getReportSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionNeighbor,
}: Readonly<ReportDiagnosticOptions>): ReportSlotDiagnostic | undefined {
  if (boxNeighbor && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  if (!motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [motionNeighbor],
  });
}

/** Clamps a rectangle from four explicit edges while enforcing 0.01 px min. */
export function createReportBounds(edges: {
  left: number;
  top: number;
  right: number;
  bottom: number;
}): StockTextRectangle {
  return {
    x: edges.left,
    y: edges.top,
    width: Math.max(0.01, edges.right - edges.left),
    height: Math.max(0.01, edges.bottom - edges.top),
  };
}

/** Returns animated paper width and height for a margin progress in [0, 1]. */
export function getReportPaperSize(margins: number): {
  width: number;
  height: number;
} {
  return {
    width:
      REPORT_PAPER_START_WIDTH +
      (REPORT_PAPER_WIDTH - REPORT_PAPER_START_WIDTH) * margins,
    height:
      REPORT_PAPER_START_HEIGHT +
      (REPORT_PAPER_HEIGHT - REPORT_PAPER_START_HEIGHT) * margins,
  };
}

/** Evaluates `ReportHeader` opacity at `frame` using theme reveal easing. */
export function getReportHeaderOpacityFromTheme(
  theme: ResolvedVideoTheme,
  frame: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame: 38,
    authoredFrames: 30,
  });
}

/** Evaluates one section's reveal opacity at `frame` from theme motion. */
export function getReportSectionRevealFromTheme(
  theme: ResolvedVideoTheme,
  index: number,
  frame: number,
): number {
  const { motion } = theme.semantic;
  const { scaleStagger } = createVideoMotionScalesFromTokens(motion);
  const revealDuration = motion.reveal.duration ?? motion.panel;
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame: 12 + index * scaleStagger(motion.stagger.list),
    authoredFrames: revealDuration,
  });
}

/**
 * Evaluates header or section page position and margin progress at `frame`
 * using theme travel easing without importing renderer motion hooks.
 */
export function getReportPagePoseFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  index: number,
  frame: number,
): ReportPagePose {
  const binding = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 104,
    authoredFrames: 32,
  });
  const margins = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 38,
    authoredFrames: 66,
  });
  const isStack = input.finalView === "stack";
  const targetX = isStack ? 80 + index * 12 : 64;
  const startY = 148 + index * 124;
  const targetY = (isStack ? 136 : 128) + index * (isStack ? 124 : 138);
  return {
    x: 110 + (targetX - 110) * binding,
    y: startY + (targetY - startY) * binding,
    margins,
  };
}
