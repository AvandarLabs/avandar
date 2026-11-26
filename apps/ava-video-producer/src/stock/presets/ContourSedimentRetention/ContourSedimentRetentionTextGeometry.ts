import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "./ContourSedimentRetention.schema";

/** Stock preset identity for Contour Sediment Retention text slots. */
export const CONTOUR_SEDIMENT_ITEM = "contour-sediment-retention";

/** Half-width of unscaled 1 px SVG strokes in Contour Sediment Retention. */
export const CONTOUR_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths for Contour Sediment Retention geometry. */
export type ContourThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
};

/** Treatment and sediment ribbon geometry sampled at one animation frame. */
export type ContourFramePose = {
  frame: number;
  treatmentX: number;
  treatmentY: number;
  retainedX: number;
  retainedY: number;
  exportedX: number;
  exportedY: number;
  ribbonHeight: number;
};

/** 2D SVG polyline point in authored viewBox coordinates. */
export type ContourPoint = Readonly<{ x: number; y: number }>;

type ContourDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type ContourSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type ContourPolylineOptions = {
  points: readonly ContourPoint[];
  halfStroke: number;
  closed?: boolean;
};

const MITER_LIMIT = 4;
const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getSegmentBox(
  start: ContourPoint,
  end: ContourPoint,
  halfStroke: number,
): StockObstacleBox {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const length = Math.hypot(deltaX, deltaY);
  if (length <= 0) {
    return {
      xMin: start.x - halfStroke,
      xMax: start.x + halfStroke,
      yMin: start.y - halfStroke,
      yMax: start.y + halfStroke,
    };
  }
  const offsetX = (Math.abs(deltaY) / length) * halfStroke;
  const offsetY = (Math.abs(deltaX) / length) * halfStroke;
  return {
    xMin: Math.min(start.x, end.x) - offsetX,
    xMax: Math.max(start.x, end.x) + offsetX,
    yMin: Math.min(start.y, end.y) - offsetY,
    yMax: Math.max(start.y, end.y) + offsetY,
  };
}

function _getJoinMiterBox(
  previous: ContourPoint,
  vertex: ContourPoint,
  next: ContourPoint,
  halfStroke: number,
): StockObstacleBox | undefined {
  const inLen = Math.hypot(previous.x - vertex.x, previous.y - vertex.y);
  const outLen = Math.hypot(next.x - vertex.x, next.y - vertex.y);
  if (inLen <= 0 || outLen <= 0) {
    return undefined;
  }
  const unitInX = (previous.x - vertex.x) / inLen;
  const unitInY = (previous.y - vertex.y) / inLen;
  const unitOutX = (next.x - vertex.x) / outLen;
  const unitOutY = (next.y - vertex.y) / outLen;
  const sinHalfAngle = Math.hypot(unitInX - unitOutX, unitInY - unitOutY) / 2;
  if (sinHalfAngle <= 0 || 1 / sinHalfAngle > MITER_LIMIT) {
    return undefined;
  }
  const bisectorX = unitInX + unitOutX;
  const bisectorY = unitInY + unitOutY;
  const bisectorLen = Math.hypot(bisectorX, bisectorY);
  if (bisectorLen <= 0) {
    return undefined;
  }
  const miterDistance = halfStroke / sinHalfAngle;
  const tipX = vertex.x - (bisectorX / bisectorLen) * miterDistance;
  const tipY = vertex.y - (bisectorY / bisectorLen) * miterDistance;
  return {
    xMin: Math.min(vertex.x, tipX),
    xMax: Math.max(vertex.x, tipX),
    yMin: Math.min(vertex.y, tipY),
    yMax: Math.max(vertex.y, tipY),
  };
}

function _travelProgress(
  theme: ResolvedVideoTheme,
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame,
    authoredFrames,
  });
}

function _sampleContourPose(
  theme: ResolvedVideoTheme,
  frame: number,
  retainedWidth: number,
): ContourFramePose {
  const place = _travelProgress(theme, frame, 36, 24);
  const travel = _travelProgress(theme, frame, 60, 30);
  const bypass = _travelProgress(theme, frame, 60, 10);
  const outflow = _travelProgress(theme, frame, 70, 20);
  const settle = _travelProgress(theme, frame, 90, theme.semantic.motion.hero);
  return {
    frame,
    treatmentX: 300 + (510 - 300) * place,
    treatmentY: 155 + (275 - 155) * place,
    retainedX: 140 + (510 - retainedWidth - 140) * travel,
    retainedY: 195 + (310 - 195) * travel,
    exportedX: frame < 70 ? 300 + 50 * bypass : 350 + 420 * outflow,
    exportedY: frame < 70 ? 238 + 112 * bypass : 350 + 15 * outflow,
    ribbonHeight: 8 + 16 * settle,
  };
}

/** Returns stroked segment and miter-join boxes for a butt-cap SVG polyline. */
export function getContourPolylineBoxes(
  options: Readonly<ContourPolylineOptions>,
): StockObstacleBox[] {
  const { points, halfStroke, closed = false } = options;
  if (points.length < 2) {
    return [];
  }
  const segmentCount = closed ? points.length : points.length - 1;
  const segmentBoxes = Array.from({ length: segmentCount }, (_u, index) => {
    return _getSegmentBox(
      points[index],
      points[(index + 1) % points.length],
      halfStroke,
    );
  });
  const joinIndices = closed
    ? points.map((_point, index) => {
        return index;
      })
    : Array.from({ length: Math.max(0, points.length - 2) }, (_u, index) => {
        return index + 1;
      });
  const miterBoxes = joinIndices.flatMap((index) => {
    const previous = points[(index - 1 + points.length) % points.length];
    const next = points[(index + 1) % points.length];
    const box = _getJoinMiterBox(previous, points[index], next, halfStroke);
    return box ? [box] : [];
  });
  return [...segmentBoxes, ...miterBoxes];
}

/** Returns scaled stroke half-widths from the active theme. */
export function getContourThemeMetrics(
  theme: ResolvedVideoTheme,
): ContourThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
  };
}

/** Creates a non-text neighbor identity for contour geometry diagnostics. */
export function createContourNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: CONTOUR_SEDIMENT_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getContourSlotDiagnostic(
  options: Readonly<ContourDiagnosticOptions>,
): ContourSlotDiagnostic | undefined {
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
    kinds: ["travel"],
    neighbors: [motionNeighbor],
  });
}

/** Samples treatment and ribbon poses across all 180 authored loop frames. */
export function getContourTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ContourFramePose[] {
  const retainedWidth =
    (160 * input.sediment.retainedKg) / input.sediment.mobilizedKg;
  return LOOP_FRAMES.map((frame) => {
    return _sampleContourPose(theme, frame, retainedWidth);
  });
}
