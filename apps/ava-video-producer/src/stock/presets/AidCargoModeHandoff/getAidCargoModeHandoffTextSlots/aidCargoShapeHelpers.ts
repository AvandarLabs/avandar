import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../AidCargoModeHandoff.schema";
import type {
  AidCargoFramePose,
  AidCargoParcelPose,
  AidCargoThemeMetrics,
} from "../AidCargoModeHandoffTextGeometry";

/** 2D coordinate point in authored Aid Cargo SVG units. */
export type AidCargoPoint = Readonly<{ x: number; y: number }>;

const SVG_MITER_LIMIT = 4;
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

function _getButtSegmentBox(
  start: AidCargoPoint,
  end: AidCargoPoint,
  halfStroke: number,
): StockObstacleBox {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const length = Math.hypot(deltaX, deltaY);
  if (length <= 0) {
    return { xMin: start.x, xMax: start.x, yMin: start.y, yMax: start.y };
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

function _getUnitDirection(
  origin: AidCargoPoint,
  target: AidCargoPoint,
): AidCargoPoint | undefined {
  const length = Math.hypot(target.x - origin.x, target.y - origin.y);
  return length > 1e-9
    ? { x: (target.x - origin.x) / length, y: (target.y - origin.y) / length }
    : undefined;
}

function _getOuterCorner(
  vertex: AidCargoPoint,
  unitEdge: AidCargoPoint,
  unitBisector: AidCargoPoint,
  halfStroke: number,
): AidCargoPoint {
  const normalX = -unitEdge.y;
  const normalY = unitEdge.x;
  const sign =
    normalX * unitBisector.x + normalY * unitBisector.y >= 0 ? 1 : -1;
  return {
    x: vertex.x + sign * normalX * halfStroke,
    y: vertex.y + sign * normalY * halfStroke,
  };
}

function _getBoxFromPoints(points: readonly AidCargoPoint[]): StockObstacleBox {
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

function _getMiterCornerBox(
  previous: AidCargoPoint,
  vertex: AidCargoPoint,
  next: AidCargoPoint,
  halfStroke: number,
): StockObstacleBox | undefined {
  const unitIn = _getUnitDirection(vertex, previous);
  const unitOut = _getUnitDirection(vertex, next);
  if (!unitIn || !unitOut) {
    return undefined;
  }
  const bisectorLength = Math.hypot(
    -(unitIn.x + unitOut.x),
    -(unitIn.y + unitOut.y),
  );
  const sinHalfAngle =
    Math.hypot(unitIn.x - unitOut.x, unitIn.y - unitOut.y) / 2;
  if (bisectorLength <= 1e-9 || sinHalfAngle <= 1e-9) {
    return undefined;
  }
  const unitBisector = {
    x: -(unitIn.x + unitOut.x) / bisectorLength,
    y: -(unitIn.y + unitOut.y) / bisectorLength,
  };
  const firstCorner = _getOuterCorner(vertex, unitIn, unitBisector, halfStroke);
  const secondCorner = _getOuterCorner(
    vertex,
    unitOut,
    unitBisector,
    halfStroke,
  );
  if (1 / sinHalfAngle > SVG_MITER_LIMIT) {
    return _getBoxFromPoints([vertex, firstCorner, secondCorner]);
  }
  const miterDistance = halfStroke / sinHalfAngle;
  return _getBoxFromPoints([
    vertex,
    firstCorner,
    {
      x: vertex.x + unitBisector.x * miterDistance,
      y: vertex.y + unitBisector.y * miterDistance,
    },
    secondCorner,
  ]);
}

/** Returns butt-cap and miter/bevel obstacle boxes for an open polyline. */
export function getAidPolylineObstacleBoxes(
  points: readonly AidCargoPoint[],
  halfStroke: number,
): StockObstacleBox[] {
  const segments = points.slice(0, -1).map((point, index) => {
    return _getButtSegmentBox(point, points[index + 1], halfStroke);
  });
  const miters = points.slice(1, -1).flatMap((vertex, index) => {
    const corner = _getMiterCornerBox(
      points[index],
      vertex,
      points[index + 2],
      halfStroke,
    );
    return corner ? [corner] : [];
  });
  return [...segments, ...miters];
}

/** Returns segment and miter/bevel-join obstacle boxes for a closed polygon. */
export function getAidClosedPolygonObstacleBoxes(
  points: readonly AidCargoPoint[],
  halfStroke: number,
): StockObstacleBox[] {
  const count = points.length;
  const segments = points.map((point, index) => {
    return _getButtSegmentBox(point, points[(index + 1) % count], halfStroke);
  });
  const miters = points.flatMap((vertex, index) => {
    const corner = _getMiterCornerBox(
      points[(index + count - 1) % count],
      vertex,
      points[(index + 1) % count],
      halfStroke,
    );
    return corner ? [corner] : [];
  });
  return [...segments, ...miters];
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
