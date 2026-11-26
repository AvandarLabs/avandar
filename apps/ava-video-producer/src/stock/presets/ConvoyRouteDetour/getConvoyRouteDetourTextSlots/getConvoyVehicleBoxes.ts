import {
  CONVOY_VEHICLE_OUTLINES,
  type ConvoyFramePose,
} from "../ConvoyRouteDetourTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../ConvoyRouteDetour.schema";

type Point = Readonly<{ x: number; y: number }>;

const SVG_MITER_LIMIT = 4;

function _getOuterCorner(
  vertex: Point,
  unitEdge: Point,
  unitBisector: Point,
  halfStroke: number,
): Point {
  const normalX = -unitEdge.y;
  const normalY = unitEdge.x;
  const sign =
    normalX * unitBisector.x + normalY * unitBisector.y >= 0 ? 1 : -1;
  return {
    x: vertex.x + sign * normalX * halfStroke,
    y: vertex.y + sign * normalY * halfStroke,
  };
}

function _getUnitVector(origin: Point, target: Point): Point | undefined {
  const length = Math.hypot(target.x - origin.x, target.y - origin.y);
  return length > 0
    ? { x: (target.x - origin.x) / length, y: (target.y - origin.y) / length }
    : undefined;
}

function _getJoinPolygon(
  previous: Point,
  vertex: Point,
  nextPoint: Point,
  halfStroke: number,
): readonly Point[] {
  const unitIn = _getUnitVector(vertex, previous);
  const unitOut = _getUnitVector(vertex, nextPoint);
  if (!unitIn || !unitOut) {
    return [];
  }
  const bisectorX = -(unitIn.x + unitOut.x);
  const bisectorY = -(unitIn.y + unitOut.y);
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  const sinHalfAngle =
    Math.hypot(unitIn.x - unitOut.x, unitIn.y - unitOut.y) / 2;
  if (bisectorLength <= 1e-12 || sinHalfAngle <= 0) {
    return [];
  }
  const unitBisector = {
    x: bisectorX / bisectorLength,
    y: bisectorY / bisectorLength,
  };
  const firstCorner = _getOuterCorner(vertex, unitIn, unitBisector, halfStroke);
  const secondCorner = _getOuterCorner(
    vertex,
    unitOut,
    unitBisector,
    halfStroke,
  );
  if (1 / sinHalfAngle > SVG_MITER_LIMIT) {
    return [vertex, firstCorner, secondCorner];
  }
  const miterDistance = halfStroke / sinHalfAngle;
  return [
    vertex,
    firstCorner,
    {
      x: vertex.x + unitBisector.x * miterDistance,
      y: vertex.y + unitBisector.y * miterDistance,
    },
    secondCorner,
  ];
}

function _getSegmentQuad(
  from: Point,
  to: Point,
  halfStroke: number,
): readonly Point[] {
  const deltaX = to.x - from.x;
  const deltaY = to.y - from.y;
  const length = Math.hypot(deltaX, deltaY);
  if (length === 0) {
    return [];
  }
  const normalX = (-deltaY / length) * halfStroke;
  const normalY = (deltaX / length) * halfStroke;
  return [
    { x: from.x + normalX, y: from.y + normalY },
    { x: to.x + normalX, y: to.y + normalY },
    { x: to.x - normalX, y: to.y - normalY },
    { x: from.x - normalX, y: from.y - normalY },
  ];
}

function _clipPolygonHalfPlane(
  polygon: readonly Point[],
  axis: "x" | "y",
  bound: number,
  keepGreater: boolean,
): Point[] {
  if (polygon.length === 0) {
    return [];
  }
  const isInside = (point: Point): boolean => {
    return keepGreater ? point[axis] >= bound : point[axis] <= bound;
  };
  return polygon.flatMap((current, index) => {
    const previous = polygon[(index + polygon.length - 1) % polygon.length];
    const prevIn = isInside(previous);
    const currIn = isInside(current);
    if (prevIn === currIn) {
      return currIn ? [current] : [];
    }
    const ratio = (bound - previous[axis]) / (current[axis] - previous[axis]);
    const intersection = {
      x: previous.x + (current.x - previous.x) * ratio,
      y: previous.y + (current.y - previous.y) * ratio,
    };
    return currIn ? [intersection, current] : [intersection];
  });
}

function _getBoxFromPoints(points: readonly Point[]): StockObstacleBox {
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

function _clipPolygonToBand(
  polygon: readonly Point[],
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const xClipped = _clipPolygonHalfPlane(
    _clipPolygonHalfPlane(polygon, "x", band.xMin, true),
    "x",
    band.xMax,
    false,
  );
  const yClipped = _clipPolygonHalfPlane(
    _clipPolygonHalfPlane(polygon, "y", band.yMin, true),
    "y",
    band.yMax,
    false,
  );
  return [
    ...(xClipped.length > 0 ? [_getBoxFromPoints(xClipped)] : []),
    ...(yClipped.length > 0 ? [_getBoxFromPoints(yClipped)] : []),
  ];
}

function _clipCircleToBand(
  center: Point,
  radius: number,
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const boxes: StockObstacleBox[] = [];
  if (center.x + radius >= band.xMin && center.x - radius <= band.xMax) {
    const clampedX = Math.max(band.xMin, Math.min(band.xMax, center.x));
    const deltaY = Math.sqrt(
      Math.max(0, radius * radius - (clampedX - center.x) ** 2),
    );
    boxes.push({
      xMin: Math.max(center.x - radius, band.xMin),
      xMax: Math.min(center.x + radius, band.xMax),
      yMin: center.y - deltaY,
      yMax: center.y + deltaY,
    });
  }
  if (center.y + radius >= band.yMin && center.y - radius <= band.yMax) {
    const clampedY = Math.max(band.yMin, Math.min(band.yMax, center.y));
    const deltaX = Math.sqrt(
      Math.max(0, radius * radius - (clampedY - center.y) ** 2),
    );
    boxes.push({
      xMin: center.x - deltaX,
      xMax: center.x + deltaX,
      yMin: Math.max(center.y - radius, band.yMin),
      yMax: Math.min(center.y + radius, band.yMax),
    });
  }
  return boxes;
}

function _getPosePolygonsAndWheels(
  vehicle: Input["vehicle"],
  pose: Readonly<ConvoyFramePose>,
  defaultHalf: number,
): { polygons: ReadonlyArray<readonly Point[]>; wheels: readonly Point[] } {
  const cos = Math.cos(pose.heading);
  const sin = Math.sin(pose.heading);
  const rotate = ([x, y]: readonly [number, number]): Point => {
    return {
      x: pose.vehicleX + x * cos - y * sin,
      y: pose.vehicleY + x * sin + y * cos,
    };
  };
  const rings = CONVOY_VEHICLE_OUTLINES[vehicle].map((ring) => {
    return ring.map(rotate);
  });
  const polygons = rings.flatMap((ring) => {
    const first = ring[0];
    const last = ring[ring.length - 1];
    const isClosed =
      ring.length >= 4 && first.x === last.x && first.y === last.y;
    const segments = ring.slice(1).map((to, index) => {
      return _getSegmentQuad(ring[index], to, defaultHalf);
    });
    const joins = ring.slice(1, -1).map((vertex, index) => {
      return _getJoinPolygon(ring[index], vertex, ring[index + 2], defaultHalf);
    });
    return [...(isClosed ? [ring.slice(0, -1)] : []), ...segments, ...joins];
  });
  const wheels = ([-14, 16] as const).map((wheelX) => {
    return rotate([wheelX, 10]);
  });
  return {
    polygons: polygons.filter((polygon) => {
      return polygon.length >= 3;
    }),
    wheels,
  };
}

function _poseNearAnyBand(
  pose: Readonly<ConvoyFramePose>,
  bands: readonly StockSlotLineBox[],
  reach: number,
): boolean {
  return bands.some((band) => {
    return (
      (pose.vehicleX + reach >= band.xMin &&
        pose.vehicleX - reach <= band.xMax) ||
      (pose.vehicleY + reach >= band.yMin && pose.vehicleY - reach <= band.yMax)
    );
  });
}

/** Returns dual-axis clipped vehicle obstacle boxes across every pose. */
export function getConvoyVehicleBoxes(
  vehicle: Input["vehicle"],
  timeline: readonly ConvoyFramePose[],
  defaultHalf: number,
  bands: readonly StockSlotLineBox[],
): StockObstacleBox[] {
  const wheelRadius = 6 + defaultHalf;
  const poseReach = 32 + defaultHalf * SVG_MITER_LIMIT;
  return timeline
    .filter((pose) => {
      return _poseNearAnyBand(pose, bands, poseReach);
    })
    .flatMap((pose) => {
      const { polygons, wheels } = _getPosePolygonsAndWheels(
        vehicle,
        pose,
        defaultHalf,
      );
      return bands.flatMap((band) => {
        return [
          ...polygons.flatMap((polygon) => {
            return _clipPolygonToBand(polygon, band);
          }),
          ...wheels.flatMap((wheel) => {
            return _clipCircleToBand(wheel, wheelRadius, band);
          }),
        ];
      });
    });
}
