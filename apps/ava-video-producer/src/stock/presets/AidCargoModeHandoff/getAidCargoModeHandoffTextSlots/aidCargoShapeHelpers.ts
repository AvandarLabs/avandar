import { getStrokeObstacleBoxes } from "../../../primitives/getStrokeObstacleBoxes";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../AidCargoModeHandoff.schema";
import type {
  AidCargoFramePose,
  AidCargoParcelPose,
  AidCargoThemeMetrics,
} from "../AidCargoModeHandoffTextGeometry";

/** 2D coordinate point in authored Aid Cargo SVG units. */
export type AidCargoPoint = Readonly<{ x: number; y: number }>;

const DIAG_STROKE_HALF = 0.5 / Math.SQRT2;

const SYMBOL_BOXES: Readonly<
  Record<Input["parcels"][number]["symbol"], StockObstacleBox>
> = {
  grain: {
    xMin: -14 - DIAG_STROKE_HALF,
    xMax: -4 + DIAG_STROKE_HALF,
    yMin: -11 - DIAG_STROKE_HALF,
    yMax: 0,
  },
  blanket: {
    xMin: -14.5,
    xMax: -3.5,
    yMin: -10.5,
    yMax: 0.5,
  },
  tool: {
    xMin: -13 - DIAG_STROKE_HALF,
    xMax: -1 + DIAG_STROKE_HALF,
    yMin: -12 - DIAG_STROKE_HALF,
    yMax: DIAG_STROKE_HALF,
  },
};

/** Returns butt-cap and miter/bevel obstacle boxes for an open polyline. */
export function getAidPolylineObstacleBoxes(
  points: readonly AidCargoPoint[],
  halfStroke: number,
): StockObstacleBox[] {
  return getStrokeObstacleBoxes({ points, halfStroke });
}

/** Returns segment and miter/bevel-join obstacle boxes for a closed polygon. */
export function getAidClosedPolygonObstacleBoxes(
  points: readonly AidCargoPoint[],
  halfStroke: number,
): StockObstacleBox[] {
  return getStrokeObstacleBoxes({ points, halfStroke, closed: true });
}

/** Returns hoist or handcart mechanism obstacles for one active parcel pose. */
export function getAidParcelMechanismObstacles(
  parcel: Readonly<AidCargoParcelPose>,
  strokeHalf: number,
): StockObstacleBox[] {
  if (parcel.mechanism === "hoist") {
    return [
      {
        xMin: parcel.x - strokeHalf,
        xMax: parcel.x + strokeHalf,
        yMin: 175,
        yMax: parcel.y - 17,
      },
    ];
  }
  if (parcel.mechanism === "handcart") {
    return [
      ...getAidPolylineObstacleBoxes(
        [
          { x: parcel.x - 20, y: parcel.y + 20 },
          { x: parcel.x + 20, y: parcel.y + 20 },
          { x: parcel.x + 25, y: parcel.y + 10 },
        ],
        strokeHalf,
      ),
      {
        xMin: parcel.x - 4,
        xMax: parcel.x + 4,
        yMin: parcel.y + 21,
        yMax: parcel.y + 29,
      },
    ];
  }
  return [];
}

/** Returns the local symbol obstacle box inside one parcel body. */
export function getAidParcelSymbolObstacle(
  symbol: Input["parcels"][number]["symbol"],
): StockObstacleBox {
  return SYMBOL_BOXES[symbol];
}

/**
 * Returns foreground parcel body and mechanism obstacles from later-painted
 * parcels shifted into the target parcel's local coordinate frame.
 */
export function getAidForegroundParcelObstaclesForPose(
  pose: Readonly<AidCargoFramePose>,
  parcelIndex: number,
  metrics: Readonly<AidCargoThemeMetrics>,
): StockObstacleBox[] {
  const target = pose.parcels[parcelIndex];
  const strokeHalf = metrics.defaultStrokeHalf;
  return pose.parcels.slice(parcelIndex + 1).flatMap((foreground) => {
    const bodyBox: StockObstacleBox = {
      xMin: foreground.x - 18 - strokeHalf - target.x,
      xMax: foreground.x + 18 + strokeHalf - target.x,
      yMin: foreground.y - 18 - strokeHalf - target.y,
      yMax: foreground.y + 18 + strokeHalf - target.y,
    };
    const mechanismBoxes = getAidParcelMechanismObstacles(
      foreground,
      strokeHalf,
    ).map((box) => {
      return {
        xMin: box.xMin - target.x,
        xMax: box.xMax - target.x,
        yMin: box.yMin - target.y,
        yMax: box.yMax - target.y,
      };
    });
    return [bodyBox, ...mechanismBoxes];
  });
}
