import {
  getStrokeObstaclePolygons,
  type StrokePoint,
} from "../../../primitives/getStrokeObstacleBoxes";
import {
  CONVOY_VEHICLE_OUTLINES,
  type ConvoyFramePose,
} from "../ConvoyRouteDetourTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../ConvoyRouteDetour.schema";

const SVG_MITER_LIMIT = 4;

function _clipPolygonHalfPlane(
  polygon: readonly StrokePoint[],
  axis: "x" | "y",
  bound: number,
  keepGreater: boolean,
): StrokePoint[] {
  if (polygon.length === 0) {
    return [];
  }
  const isInside = (point: StrokePoint): boolean => {
    return keepGreater ? point[axis] >= bound : point[axis] <= bound;
  };
  return polygon.flatMap((currentPoint, index) => {
    const previousPoint =
      polygon[(index + polygon.length - 1) % polygon.length];
    const isPreviousInside = isInside(previousPoint);
    const isCurrentInside = isInside(currentPoint);
    if (isPreviousInside === isCurrentInside) {
      return isCurrentInside ? [currentPoint] : [];
    }
    const ratio =
      (bound - previousPoint[axis]) /
      (currentPoint[axis] - previousPoint[axis]);
    const intersection = {
      x: previousPoint.x + (currentPoint.x - previousPoint.x) * ratio,
      y: previousPoint.y + (currentPoint.y - previousPoint.y) * ratio,
    };
    return isCurrentInside ? [intersection, currentPoint] : [intersection];
  });
}

function _getBoxFromPoints(points: readonly StrokePoint[]): StockObstacleBox {
  const xCoordinates = points.map((point) => {
    return point.x;
  });
  const yCoordinates = points.map((point) => {
    return point.y;
  });
  return {
    xMin: Math.min(...xCoordinates),
    xMax: Math.max(...xCoordinates),
    yMin: Math.min(...yCoordinates),
    yMax: Math.max(...yCoordinates),
  };
}

function _clipPolygonToBand(
  polygon: readonly StrokePoint[],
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
  center: StrokePoint,
  radius: number,
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const overlapsX =
    center.x + radius >= band.xMin && center.x - radius <= band.xMax;
  const overlapsY =
    center.y + radius >= band.yMin && center.y - radius <= band.yMax;
  const clampedX = Math.max(band.xMin, Math.min(band.xMax, center.x));
  const clampedY = Math.max(band.yMin, Math.min(band.yMax, center.y));
  const deltaY = overlapsX
    ? Math.sqrt(Math.max(0, radius * radius - (clampedX - center.x) ** 2))
    : 0;
  const deltaX = overlapsY
    ? Math.sqrt(Math.max(0, radius * radius - (clampedY - center.y) ** 2))
    : 0;
  return [
    ...(overlapsX
      ? [
          {
            xMin: Math.max(center.x - radius, band.xMin),
            xMax: Math.min(center.x + radius, band.xMax),
            yMin: center.y - deltaY,
            yMax: center.y + deltaY,
          },
        ]
      : []),
    ...(overlapsY
      ? [
          {
            xMin: center.x - deltaX,
            xMax: center.x + deltaX,
            yMin: Math.max(center.y - radius, band.yMin),
            yMax: Math.min(center.y + radius, band.yMax),
          },
        ]
      : []),
  ];
}

function _getPosePolygonsAndWheels(
  vehicle: Input["vehicle"],
  pose: Readonly<ConvoyFramePose>,
  defaultHalf: number,
): {
  polygons: ReadonlyArray<readonly StrokePoint[]>;
  wheels: readonly StrokePoint[];
} {
  const cosine = Math.cos(pose.heading);
  const sine = Math.sin(pose.heading);
  const rotate = ([x, y]: readonly [number, number]): StrokePoint => {
    return {
      x: pose.vehicleX + x * cosine - y * sine,
      y: pose.vehicleY + x * sine + y * cosine,
    };
  };
  const rings = CONVOY_VEHICLE_OUTLINES[vehicle].map((ring) => {
    return ring.map(rotate);
  });
  const polygons = rings.flatMap((ring) => {
    const firstPoint = ring[0];
    const lastPoint = ring[ring.length - 1];
    const isClosed =
      ring.length >= 4 &&
      firstPoint.x === lastPoint.x &&
      firstPoint.y === lastPoint.y;
    const strokePolygons = getStrokeObstaclePolygons({
      points: ring,
      halfStroke: defaultHalf,
      minimumLength: 0,
      minimumBisectorLength: 1e-12,
      minimumSinHalfAngle: 0,
    });
    return [...(isClosed ? [ring.slice(0, -1)] : []), ...strokePolygons];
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
