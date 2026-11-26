import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { projectGlobePoint } from "../../geography/projectGlobePoint/projectGlobePoint";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { makeIncidentLeaderFromPoints } from "./makeIncidentLeaderFromPoints";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "./FictionalConflictGlobe.schema";

/** Stock preset identity for Fictional Conflict Globe text slots. */
export const CONFLICT_GLOBE_ITEM = "fictional-conflict-globe";

/** Half-width of unscaled 1 px SVG strokes in Fictional Conflict Globe. */
export const GLOBE_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths for Fictional Conflict Globe geometry. */
export type GlobeThemeMetrics = {
  emphasisHalf: number;
  surfaceHalf: number;
};

/** Projected incident visibility and coordinates at one animation frame. */
export type GlobeIncidentPose = {
  index: number;
  visible: boolean;
  x: number;
  y: number;
  leaderPath: string | undefined;
};

/** Globe longitude and projected incident markers sampled at one frame. */
export type GlobeFramePose = {
  frame: number;
  visible: boolean;
  longitude: number;
  incidents: readonly GlobeIncidentPose[];
};

type GlobeDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type GlobeSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type Point = Readonly<{ x: number; y: number }>;

const MITER_LIMIT = 4;
const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getSegmentBox(
  start: Point,
  end: Point,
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
  previous: Point,
  vertex: Point,
  next: Point,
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

/** Parses a bent leader path into stroked segment and miter boxes. */
export function getGlobeLeaderBoxes(
  pathData: string,
  halfStroke: number,
): StockObstacleBox[] {
  const vertices = [...pathData.matchAll(/[ML]([\d.e+-]+) ([\d.e+-]+)/g)].map(
    (match) => {
      return { x: Number(match[1]), y: Number(match[2]) };
    },
  );
  const horizontalMatch = pathData.match(/H([\d.e+-]+)/);
  const points =
    horizontalMatch && vertices.length > 0
      ? [
          ...vertices,
          {
            x: Number(horizontalMatch[1]),
            y: vertices[vertices.length - 1].y,
          },
        ]
      : vertices;
  if (points.length < 2) {
    return [];
  }
  const segments = points.slice(1).map((end, index) => {
    return _getSegmentBox(points[index], end, halfStroke);
  });
  const miters = points.slice(1, -1).flatMap((vertex, index) => {
    const box = _getJoinMiterBox(
      points[index],
      vertex,
      points[index + 2],
      halfStroke,
    );
    return box ? [box] : [];
  });
  return [...segments, ...miters];
}

/** Returns scaled stroke half-widths from the active theme. */
export function getGlobeThemeMetrics(
  theme: ResolvedVideoTheme,
): GlobeThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    surfaceHalf: Math.max(GLOBE_UNIT_HALF_STROKE, scales.stroke(0.7) / 2),
  };
}

/** Creates a non-text neighbor identity for globe geometry diagnostics. */
export function createGlobeNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: CONFLICT_GLOBE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-shape or uncertified travel easing diagnostics. */
export function getGlobeSlotDiagnostic(
  options: Readonly<GlobeDiagnosticOptions>,
): GlobeSlotDiagnostic | undefined {
  const { theme, shapeNeighbor, motionNeighbor } = options;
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

function _sampleIncidentPose(
  input: Readonly<Input>,
  longitude: number,
  incident: Input["incidents"][number],
  index: number,
): GlobeIncidentPose {
  const projected = projectGlobePoint({
    ...incident,
    centerLongitude: longitude,
    centerLatitude: 0,
    radius: 195,
  });
  const x = 390 + projected.x;
  const y = 285 + projected.y;
  const leaderPath =
    projected.visible && input.showLabels
      ? makeIncidentLeaderFromPoints({
          incident,
          incidents: input.incidents,
          longitude,
          x,
          y,
          labelY: 145 + index * 100,
        })
      : undefined;
  return { index, visible: projected.visible, x, y, leaderPath };
}

/** Samples globe rotation, incident markers, and leaders across 180 frames. */
export function getGlobeTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): GlobeFramePose[] {
  const sweep =
    ((input.longitudeSweep.end - input.longitudeSweep.start + 540) % 360) - 180;
  const hero = theme.semantic.motion.hero;
  return LOOP_FRAMES.map((frame) => {
    const opacity = getMotionEasingProgressFromTheme({
      theme,
      kind: "reveal",
      frame,
      startFrame: 12,
      authoredFrames: hero,
    });
    const sweepProgress = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 24,
      authoredFrames: 84,
    });
    const longitude = input.longitudeSweep.start + sweep * sweepProgress;
    const incidents = input.incidents.map((incident, index) => {
      return _sampleIncidentPose(input, longitude, incident, index);
    });
    return { frame, visible: opacity > 0, longitude, incidents };
  });
}
