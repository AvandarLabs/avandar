import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "./GrievanceRemedyRetest.schema";

/** Stock preset identity for Grievance Remedy Retest text slots. */
export const GRIEVANCE_REMEDY_ITEM = "grievance-remedy-retest";

/** Half-width of unscaled 1 px SVG strokes in Grievance Remedy Retest. */
export const GRIEVANCE_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths derived from the active theme. */
export type GrievanceThemeMetrics = Readonly<{
  personHalf: number;
  emphasisHalf: number;
  heavyHalf: number;
  handHalf: number;
  oldPartHalf: number;
}>;

/** Animated geometry state sampled at one frame of the 180-frame loop. */
export type GrievanceFramePose = Readonly<{
  frame: number;
  functioning: number;
  attempt: number;
  replacement: number;
  replacementVisible: boolean;
  isInitialReach: boolean;
  isRetestReach: boolean;
  reach: number;
  isWorkerHandMounted: boolean;
  isComplaintMounted: boolean;
  isComplaintHandMounted: boolean;
  complaint: number;
}>;

type GrievanceDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type GrievanceSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type Point2D = Readonly<{ x: number; y: number }>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

const MITER_LIMIT = 4;

function _getUnitVector(from: Point2D, to: Point2D): Point2D | undefined {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  return length > 0 ? { x: dx / length, y: dy / length } : undefined;
}

function _getNormalOffsets(
  vertex: Point2D,
  unit: Point2D,
  halfStroke: number,
): Point2D[] {
  return [
    { x: vertex.x - unit.y * halfStroke, y: vertex.y + unit.x * halfStroke },
    { x: vertex.x + unit.y * halfStroke, y: vertex.y - unit.x * halfStroke },
  ];
}

function _getCornerOutsetPoints(
  previous: Point2D,
  vertex: Point2D,
  next: Point2D,
  halfStroke: number,
): Point2D[] {
  const unitIn = _getUnitVector(vertex, previous);
  const unitOut = _getUnitVector(vertex, next);
  if (!unitIn || !unitOut) {
    return [vertex];
  }
  const basePoints = [
    ..._getNormalOffsets(vertex, unitIn, halfStroke),
    ..._getNormalOffsets(vertex, unitOut, halfStroke),
  ];
  const sinHalfAngle =
    Math.hypot(unitIn.x - unitOut.x, unitIn.y - unitOut.y) / 2;
  const bisectorX = -(unitIn.x + unitOut.x);
  const bisectorY = -(unitIn.y + unitOut.y);
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  if (
    sinHalfAngle <= 0 ||
    1 / sinHalfAngle > MITER_LIMIT ||
    bisectorLength === 0
  ) {
    return basePoints;
  }
  const miterLength = halfStroke / sinHalfAngle;
  return [
    ...basePoints,
    {
      x: vertex.x + (bisectorX / bisectorLength) * miterLength,
      y: vertex.y + (bisectorY / bisectorLength) * miterLength,
    },
  ];
}

/**
 * Computes an exact axis-aligned stroke bounding box for a closed SVG polygon
 * using the SVG miter join formula with default `strokeMiterlimit="4"`.
 */
export function getGrievancePolygonBox(
  points: readonly Point2D[],
  halfStroke: number,
): StockObstacleBox {
  const samples = points.flatMap((vertex, index) => {
    const previous = points[(index - 1 + points.length) % points.length];
    const next = points[(index + 1) % points.length];
    return _getCornerOutsetPoints(previous, vertex, next, halfStroke);
  });
  return {
    xMin: Math.min(
      ...samples.map((point) => {
        return point.x;
      }),
    ),
    xMax: Math.max(
      ...samples.map((point) => {
        return point.x;
      }),
    ),
    yMin: Math.min(
      ...samples.map((point) => {
        return point.y;
      }),
    ),
    yMax: Math.max(
      ...samples.map((point) => {
        return point.y;
      }),
    ),
  };
}

/** Returns scaled stroke half-widths from the active video theme. */
export function getGrievanceThemeMetrics(
  theme: ResolvedVideoTheme,
): GrievanceThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    personHalf: scales.stroke(2.5) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    handHalf: scales.stroke(5) / 2,
    oldPartHalf: scales.stroke(6) / 2,
  };
}

/** Creates a non-text neighbor identity for grievance geometry diagnostics. */
export function createGrievanceNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: GRIEVANCE_REMEDY_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getGrievanceSlotDiagnostic(
  options: Readonly<GrievanceDiagnosticOptions>,
): GrievanceSlotDiagnostic | undefined {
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
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["reveal"],
    neighbors: [motionNeighbor],
  });
}

function _sampleReveal(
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

/** Samples object, repair, and complaint motion across all 180 frames. */
export function getGrievanceTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): GrievanceFramePose[] {
  const whip = theme.semantic.motion.whip;
  return LOOP_FRAMES.map((frame) => {
    const retestRamp = _sampleReveal(theme, frame, 98, 10);
    const functioning =
      input.testResults.after === "functioning" ? retestRamp : 0;
    const initialAttempt =
      8 * Math.sin(Math.PI * _sampleReveal(theme, frame, 20, 10));
    const retestAttempt =
      input.testResults.after !== "not-tested"
        ? 8 * Math.sin(Math.PI * retestRamp)
        : 0;
    const isRetestReach =
      frame >= 88 && frame <= 108 && input.testResults.after !== "not-tested";
    const isInitialReach = frame >= 10 && frame <= 30;
    const reach = isRetestReach
      ? _sampleReveal(theme, frame, 88, whip)
      : _sampleReveal(theme, frame, 10, 10);
    return {
      frame,
      functioning,
      attempt: initialAttempt + retestAttempt,
      replacement: _sampleReveal(theme, frame, 56, 22),
      replacementVisible: _sampleReveal(theme, frame, 44, whip) > 0,
      isInitialReach,
      isRetestReach,
      reach,
      isWorkerHandMounted: frame >= 44 && frame <= 78,
      isComplaintMounted: input.showComplaintMarker && frame >= 32,
      isComplaintHandMounted:
        input.showComplaintMarker && frame >= 32 && frame <= 42,
      complaint: _sampleReveal(theme, frame, 32, 10),
    };
  });
}
