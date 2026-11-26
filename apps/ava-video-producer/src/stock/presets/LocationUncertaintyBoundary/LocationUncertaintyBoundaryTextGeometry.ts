import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";

/** Stock preset identity for Location Uncertainty Boundary text slots. */
export const LOCATION_BOUNDARY_ITEM = "location-uncertainty-boundary";

/** Half-width of unscaled 1 px SVG strokes in Location Uncertainty Boundary. */
export const LOCATION_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths and chip corner radius from the active theme. */
export type LocationThemeMetrics = Readonly<{
  defaultHalf: number;
  outlineHalf: number;
  connectorHalf: number;
  chipRadius: number;
}>;

/** Footprint, district-lift, and accounting-bracket ramps at one frame. */
export type LocationFramePose = Readonly<{
  frame: number;
  footprintRamp: number;
  lift: number;
  bracketRamp: number;
}>;

/** 2D point in authored viewBox coordinates. */
export type LocationPoint = Readonly<{ x: number; y: number }>;

type LocationDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type LocationSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

const MITER_LIMIT = 4;

function _getUnitVector(
  from: LocationPoint,
  to: LocationPoint,
): LocationPoint | undefined {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  return length > 0 ? { x: dx / length, y: dy / length } : undefined;
}

function _getNormalOffsets(
  vertex: LocationPoint,
  unit: LocationPoint,
  halfStroke: number,
): LocationPoint[] {
  return [
    { x: vertex.x - unit.y * halfStroke, y: vertex.y + unit.x * halfStroke },
    { x: vertex.x + unit.y * halfStroke, y: vertex.y - unit.x * halfStroke },
  ];
}

function _getJoinOutsetPoints(
  previous: LocationPoint,
  vertex: LocationPoint,
  next: LocationPoint,
  halfStroke: number,
): LocationPoint[] {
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
 * Computes an exact axis-aligned stroke box for an open polyline or closed
 * polygon using butt caps and SVG miter joins (`strokeMiterlimit="4"`).
 */
export function getLocationPolylineBox(
  points: readonly LocationPoint[],
  halfStroke: number,
  closed: boolean,
): StockObstacleBox {
  const samples = points.flatMap((vertex, index) => {
    const isStart = index === 0;
    const isEnd = index === points.length - 1;
    if (!closed && isStart && points.length > 1) {
      const unit = _getUnitVector(vertex, points[1]);
      return unit ? _getNormalOffsets(vertex, unit, halfStroke) : [vertex];
    }
    if (!closed && isEnd && points.length > 1) {
      const unit = _getUnitVector(vertex, points[index - 1]);
      return unit ? _getNormalOffsets(vertex, unit, halfStroke) : [vertex];
    }
    const previous = points[(index - 1 + points.length) % points.length];
    const next = points[(index + 1) % points.length];
    return _getJoinOutsetPoints(previous, vertex, next, halfStroke);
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

/** Returns scaled stroke half-widths and chip corner radius from the theme. */
export function getLocationThemeMetrics(
  theme: ResolvedVideoTheme,
): LocationThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    outlineHalf: scales.stroke(theme.semantic.stroke.outline) / 2,
    connectorHalf: scales.stroke(0.8) / 2,
    chipRadius: scales.corner(theme.semantic.corner.chip),
  };
}

/** Creates a non-text neighbor identity for location geometry diagnostics. */
export function createLocationNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: LOCATION_BOUNDARY_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified reveal easing diagnostics. */
export function getLocationSlotDiagnostic(
  options: Readonly<LocationDiagnosticOptions>,
): LocationSlotDiagnostic | undefined {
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
  return motionNeighbor
    ? getUncertifiedMotionEasingFromTheme({
        theme,
        kinds: ["reveal"],
        neighbors: [motionNeighbor],
      })
    : undefined;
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

/** Samples footprint, district-lift, and bracket ramps across 180 frames. */
export function getLocationTimelineFromTheme(
  theme: ResolvedVideoTheme,
): LocationFramePose[] {
  return LOOP_FRAMES.map((frame) => {
    return {
      frame,
      footprintRamp: _sampleReveal(theme, frame, 36, 48),
      lift: _sampleReveal(theme, frame, 60, 36),
      bracketRamp: _sampleReveal(theme, frame, 72, 36),
    };
  });
}
