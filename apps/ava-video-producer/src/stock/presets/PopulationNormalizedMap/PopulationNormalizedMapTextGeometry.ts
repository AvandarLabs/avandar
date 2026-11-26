import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";

/** Stock preset identity for Population Normalized Map text slots. */
export const POPULATION_MAP_ITEM = "population-normalized-map";

/** Scaled stroke half-widths for Population Normalized Map shapes. */
export type PopulationThemeMetrics = {
  outlineHalf: number;
  unitHalf: number;
};

/** Lifted zone height and opacity ramps at one animation frame. */
export type PopulationFramePose = {
  frame: number;
  lift: number;
  shadeProgress: number;
  connectorOpacity: number;
  fractionOpacity: number;
};

/** 2D point in authored stock viewBox coordinates. */
export type Point2D = Readonly<{ x: number; y: number }>;

type PopulationDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type PopulationSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

const MITER_LIMIT = 4;

function _unitVector(from: Point2D, to: Point2D): Point2D | null {
  const deltaX = to.x - from.x;
  const deltaY = to.y - from.y;
  const length = Math.hypot(deltaX, deltaY);
  return length > 0 ? { x: deltaX / length, y: deltaY / length } : null;
}

function _getCornerPoints(
  previous: Point2D,
  current: Point2D,
  next: Point2D,
  halfWidth: number,
): Point2D[] {
  const unitIn = _unitVector(current, previous);
  const unitOut = _unitVector(current, next);
  if (!unitIn || !unitOut) {
    return [current];
  }
  const bevelPoints: Point2D[] = [
    {
      x: current.x - unitIn.y * halfWidth,
      y: current.y + unitIn.x * halfWidth,
    },
    {
      x: current.x + unitIn.y * halfWidth,
      y: current.y - unitIn.x * halfWidth,
    },
    {
      x: current.x - unitOut.y * halfWidth,
      y: current.y + unitOut.x * halfWidth,
    },
    {
      x: current.x + unitOut.y * halfWidth,
      y: current.y - unitOut.x * halfWidth,
    },
  ];
  const sinHalfAngle =
    Math.hypot(unitIn.x - unitOut.x, unitIn.y - unitOut.y) / 2;
  if (sinHalfAngle <= 0 || 1 / sinHalfAngle > MITER_LIMIT) {
    return bevelPoints;
  }
  const bisectorX = -(unitIn.x + unitOut.x);
  const bisectorY = -(unitIn.y + unitOut.y);
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  if (bisectorLength <= 0) {
    return bevelPoints;
  }
  const miterDistance = halfWidth / sinHalfAngle;
  return [
    ...bevelPoints,
    {
      x: current.x + (bisectorX / bisectorLength) * miterDistance,
      y: current.y + (bisectorY / bisectorLength) * miterDistance,
    },
  ];
}

function _pointsToBox(points: readonly Point2D[]): StockObstacleBox {
  const xs = points.map((point) => {
    return point.x;
  });
  const ys = points.map((point) => {
    return point.y;
  });
  return {
    xMin: Math.min(...xs),
    xMax: Math.max(...xs),
    yMin: Math.min(...ys),
    yMax: Math.max(...ys),
  };
}

/**
 * Computes the exact SVG stroked bounding box of a closed polygon under
 * `strokeMiterlimit="4"`.
 */
export function getMiteredPolygonBox(
  vertices: readonly Point2D[],
  halfWidth: number,
): StockObstacleBox {
  const count = vertices.length;
  const cornerPoints = vertices.flatMap((current, index) => {
    const previous = vertices[(index + count - 1) % count];
    const next = vertices[(index + 1) % count];
    return _getCornerPoints(previous, current, next, halfWidth);
  });
  return _pointsToBox(cornerPoints);
}

/**
 * Computes the exact SVG stroked bounding box of a single mitered vertex join
 * under `strokeMiterlimit="4"`.
 */
export function getMiterJoinBox(
  previous: Point2D,
  current: Point2D,
  next: Point2D,
  halfWidth: number,
): StockObstacleBox {
  return _pointsToBox(_getCornerPoints(previous, current, next, halfWidth));
}

/** Returns scaled stroke half-widths from the active video theme. */
export function getPopulationThemeMetrics(
  theme: ResolvedVideoTheme,
): PopulationThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    outlineHalf: scales.stroke(theme.semantic.stroke.outline) / 2,
    unitHalf: 0.5,
  };
}

/** Creates a non-text neighbor identity for map geometry diagnostics. */
export function createPopulationNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: POPULATION_MAP_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-shape or uncertified motion easing diagnostics. */
export function getPopulationSlotDiagnostic(
  options: Readonly<PopulationDiagnosticOptions>,
): PopulationSlotDiagnostic | undefined {
  const { theme, shapeNeighbor, motionNeighbor } = options;
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel", "entrance", "reveal"],
    neighbors: [motionNeighbor],
  });
}

/** Samples zone lift, shade, connector, and fraction ramps over 180 frames. */
export function getPopulationTimelineFromTheme(
  theme: ResolvedVideoTheme,
): PopulationFramePose[] {
  return LOOP_FRAMES.map((frame) => {
    const liftUp = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 36,
      authoredFrames: 36,
    });
    const liftDown = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 72,
      authoredFrames: 36,
    });
    const connectorOpacity = getMotionEasingProgressFromTheme({
      theme,
      kind: "entrance",
      frame,
      startFrame: 36,
      authoredFrames: 36,
    });
    const fractionOpacity = getMotionEasingProgressFromTheme({
      theme,
      kind: "reveal",
      frame,
      startFrame: 36,
      authoredFrames: 36,
    });
    return {
      frame,
      lift: 32 * liftUp * (1 - liftDown),
      shadeProgress: liftDown,
      connectorOpacity,
      fractionOpacity,
    };
  });
}
