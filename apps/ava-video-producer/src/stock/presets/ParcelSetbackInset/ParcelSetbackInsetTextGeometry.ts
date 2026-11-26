import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import {
  makeParcelEnvelopeGeometryFromParcel,
  type ParcelEnvelopeGeometry,
} from "./makeParcelEnvelopeGeometryFromParcel";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../primitives/getStockSlotLineBounds";
import type { Input } from "./ParcelSetbackInset.schema";

/** Stock preset identity for Parcel Setback Inset text slots. */
export const PARCEL_SETBACK_ITEM = "parcel-setback-inset";

/** Scaled stroke half-widths used by Parcel Setback Inset shapes. */
export type ParcelThemeMetrics = {
  outlineHalf: number;
  defaultHalf: number;
  tickHalf: number;
  leaderHalf: number;
};

/** Projected footprint rectangle in authored viewBox coordinates. */
export type FootprintBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Parcel envelope and lowering footprint state at one animation frame. */
export type ParcelFramePose = {
  frame: number;
  progress: number;
  placement: number;
  footprintOpacity: number;
  parcels: readonly ParcelEnvelopeGeometry[];
  footprint: FootprintBox;
};

type ParcelDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type ParcelSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type Point = Readonly<{ x: number; y: number }>;

type LineSegment = Readonly<{
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  halfWidth: number;
}>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _clipPolygonHalfPlane(
  polygon: readonly Point[],
  isInside: (point: Point) => boolean,
  intersect: (first: Point, second: Point) => Point,
): Point[] {
  if (polygon.length === 0) {
    return [];
  }
  return polygon.flatMap((current, index) => {
    const previous = polygon[(index + polygon.length - 1) % polygon.length];
    const currentIn = isInside(current);
    const previousIn = isInside(previous);
    if (currentIn && previousIn) {
      return [current];
    }
    if (currentIn) {
      return [intersect(previous, current), current];
    }
    if (previousIn) {
      return [intersect(previous, current)];
    }
    return [];
  });
}

function _intersectVertical(first: Point, second: Point, x: number): Point {
  const ratio = (x - first.x) / (second.x - first.x);
  return { x, y: first.y + ratio * (second.y - first.y) };
}

function _intersectHorizontal(first: Point, second: Point, y: number): Point {
  const ratio = (y - first.y) / (second.y - first.y);
  return { x: first.x + ratio * (second.x - first.x), y };
}

function _getButtSegmentQuad(segment: LineSegment): Point[] {
  const deltaX = segment.x2 - segment.x1;
  const deltaY = segment.y2 - segment.y1;
  const length = Math.hypot(deltaX, deltaY);
  if (length === 0) {
    return [];
  }
  const offsetX = (-deltaY / length) * segment.halfWidth;
  const offsetY = (deltaX / length) * segment.halfWidth;
  return [
    { x: segment.x1 + offsetX, y: segment.y1 + offsetY },
    { x: segment.x2 + offsetX, y: segment.y2 + offsetY },
    { x: segment.x2 - offsetX, y: segment.y2 - offsetY },
    { x: segment.x1 - offsetX, y: segment.y1 - offsetY },
  ];
}

function _polygonToBox(polygon: readonly Point[]): StockObstacleBox | null {
  if (polygon.length === 0) {
    return null;
  }
  const xs = polygon.map((point) => {
    return point.x;
  });
  const ys = polygon.map((point) => {
    return point.y;
  });
  return {
    xMin: Math.min(...xs),
    xMax: Math.max(...xs),
    yMin: Math.min(...ys),
    yMax: Math.max(...ys),
  };
}

function _clipBandStrip(
  quad: readonly Point[],
  band: Readonly<StockSlotLineBox>,
  axis: "x" | "y",
): StockObstacleBox | null {
  const minEdge = axis === "x" ? band.xMin : band.yMin;
  const maxEdge = axis === "x" ? band.xMax : band.yMax;
  const intersect = axis === "x" ? _intersectVertical : _intersectHorizontal;
  const afterMin = _clipPolygonHalfPlane(
    quad,
    (point) => {
      return point[axis] >= minEdge;
    },
    (first, second) => {
      return intersect(first, second, minEdge);
    },
  );
  const clipped = _clipPolygonHalfPlane(
    afterMin,
    (point) => {
      return point[axis] <= maxEdge;
    },
    (first, second) => {
      return intersect(first, second, maxEdge);
    },
  );
  return _polygonToBox(clipped);
}

/**
 * Clips a butt-capped diagonal segment to each band's horizontal and vertical
 * strips so obstacle boxes stay exact without empty diagonal AABB corners.
 */
export function getSegmentObstaclesForBands(
  segment: LineSegment,
  bands: readonly StockSlotLineBox[],
): StockObstacleBox[] {
  const quad = _getButtSegmentQuad(segment);
  if (quad.length === 0) {
    return [];
  }
  return bands.flatMap((band) => {
    const verticalBox = _clipBandStrip(quad, band, "x");
    const horizontalBox = _clipBandStrip(quad, band, "y");
    return [
      ...(verticalBox ? [verticalBox] : []),
      ...(horizontalBox ? [horizontalBox] : []),
    ];
  });
}

/** Returns scaled stroke half-widths from the active video theme. */
export function getParcelThemeMetrics(
  theme: ResolvedVideoTheme,
): ParcelThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    outlineHalf: scales.stroke(theme.semantic.stroke.outline) / 2,
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    tickHalf: scales.stroke(0.8) / 2,
    leaderHalf: 0.5,
  };
}

/** Creates a non-text neighbor identity for parcel geometry diagnostics. */
export function createParcelNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: PARCEL_SETBACK_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getParcelSlotDiagnostic(
  options: Readonly<ParcelDiagnosticOptions>,
): ParcelSlotDiagnostic | undefined {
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
    kinds: ["travel", "reveal"],
    neighbors: [motionNeighbor],
  });
}

/** Samples parcel inset envelopes and structure footprint across 180 frames. */
export function getParcelTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ParcelFramePose[] {
  const { chip } = theme.semantic.motion;
  const footprintX =
    70 + (input.placement.centerX - input.structure.width / 2) * 4.8;
  const baseFootprintY =
    160 + (input.placement.centerY - input.structure.height / 2) * 2.8;
  const footprintWidth = input.structure.width * 4.8;
  const footprintHeight = input.structure.height * 2.8;
  return LOOP_FRAMES.map((frame) => {
    const progress = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 36,
      authoredFrames: 48,
    });
    const placement = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 84,
      authoredFrames: 24,
    });
    const footprintOpacity = getMotionEasingProgressFromTheme({
      theme,
      kind: "reveal",
      frame,
      startFrame: 78,
      authoredFrames: chip,
    });
    return {
      frame,
      progress,
      placement,
      footprintOpacity,
      parcels: input.parcels.map((parcel) => {
        return makeParcelEnvelopeGeometryFromParcel({
          parcel,
          setback: input.setback,
          progress,
        });
      }),
      footprint: {
        x: footprintX,
        y: baseFootprintY - 32 * (1 - placement),
        width: footprintWidth,
        height: footprintHeight,
      },
    };
  });
}
