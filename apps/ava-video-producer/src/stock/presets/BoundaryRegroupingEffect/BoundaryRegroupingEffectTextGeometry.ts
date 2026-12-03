import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getIntersectedStockBounds } from "../../primitives/getIntersectedStockBounds";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import {
  STOCK_TEXT_CANVAS,
  getStockTextPaint,
} from "../../primitives/stockTextSlots";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "./BoundaryRegroupingEffect.schema";

/** Stock preset identity for Boundary Regrouping Effect text slots. */
export const BOUNDARY_REGROUPING_ITEM = "boundary-regrouping-effect";

/** Canvas boundary edges shared by Boundary Regrouping slot clearers. */
export const BOUNDARY_CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

/** Scaled seam and cell border half-widths derived from the active theme. */
export type BoundaryThemeMetrics = {
  seamHalf: number;
  borderInset: number;
};

/** Partition seam vertical lift and visibility at one loop frame. */
export type BoundaryFramePose = {
  frame: number;
  seam0Y: number;
  seam0Visible: boolean;
  seam1Y: number;
  seam1Visible: boolean;
};

type BoundaryDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type BoundarySlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type CircleBoundsOptions = {
  slot: TextSlot;
  centerX: number;
  centerY: number;
  innerRadius: number;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

const CELL_STROKE_HALF = 0.5;
const ZONE_KEY_RADIUS = 9;
const ZONE_KEY_STROKE_HALF = 0.5;

function _getRevealProgress(
  theme: ResolvedVideoTheme,
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame,
    authoredFrames,
  });
}

/** Returns scaled seam stroke half-width and settled cell border inset. */
export function getBoundaryThemeMetrics(
  theme: ResolvedVideoTheme,
): BoundaryThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const seamHalf = scales.stroke(theme.semantic.stroke.heavy) / 2;
  return {
    seamHalf,
    borderInset: Math.max(CELL_STROKE_HALF, seamHalf),
  };
}

/** Creates a non-text neighbor identity for Boundary Regrouping diagnostics. */
export function createBoundaryNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: BOUNDARY_REGROUPING_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified reveal-easing diagnostics. */
export function getBoundarySlotDiagnostic(
  options: Readonly<BoundaryDiagnosticOptions>,
): BoundarySlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionNeighbor } = options;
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
    kinds: ["reveal"],
    neighbors: [motionNeighbor],
  });
}

/** Samples both partition seam lifts and visibility across 180 loop frames. */
export function getBoundaryTimelineFromTheme(
  theme: ResolvedVideoTheme,
): BoundaryFramePose[] {
  const { motion } = theme.semantic;
  const revealFrames = motion.reveal.duration ?? motion.panel;
  return LOOP_FRAMES.map((frame) => {
    const lift = _getRevealProgress(theme, frame, 36, 36);
    const fadeOut = _getRevealProgress(theme, frame, 60, revealFrames);
    const lower = _getRevealProgress(theme, frame, 72, 36);
    return {
      frame,
      seam0Y: -28 * lift,
      seam0Visible: 1 - fadeOut > 0,
      seam1Y: -28 * (1 - lower),
      seam1Visible: lower > 0,
    };
  });
}

/** Returns the top-left-most atomic cell anchoring a zone's key badge. */
export function getBoundaryZoneFirstCell(
  cells: ReadonlyArray<Input["cells"][number]>,
): Input["cells"][number] {
  return [...cells].sort((first, second) => {
    return first.row - second.row || first.column - second.column;
  })[0];
}

/** Returns the painted bounding box of a zone's key badge circle. */
export function getBoundaryZoneKeyObstacle(
  cell: Readonly<Input["cells"][number]>,
): StockObstacleBox {
  const centerX = 70 + cell.column * 120;
  const centerY = 150 + cell.row * 110;
  const outer = ZONE_KEY_RADIUS + ZONE_KEY_STROKE_HALF;
  return {
    xMin: centerX - outer,
    xMax: centerX + outer,
    yMin: centerY - outer,
    yMax: centerY + outer,
  };
}

/** Computes exact circle interior bounds for one text slot's painted box. */
export function getBoundaryCircleBounds(
  options: Readonly<CircleBoundsOptions>,
): StockTextRectangle {
  const { slot, centerX, centerY, innerRadius } = options;
  const paint = getStockTextPaint(slot);
  const maxDx = paint
    ? Math.max(Math.abs(paint.xMin - centerX), Math.abs(paint.xMax - centerX))
    : 0;
  const maxDy = paint
    ? Math.max(Math.abs(paint.yMin - centerY), Math.abs(paint.yMax - centerY))
    : 0;
  const halfWidth = Math.sqrt(Math.max(0, innerRadius ** 2 - maxDy ** 2));
  const halfHeight = Math.sqrt(Math.max(0, innerRadius ** 2 - maxDx ** 2));
  return getIntersectedStockBounds(STOCK_TEXT_CANVAS, {
    x: centerX - halfWidth,
    y: centerY - halfHeight,
    width: Math.max(0.01, halfWidth * 2),
    height: Math.max(0.01, halfHeight * 2),
  });
}
