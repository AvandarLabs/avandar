import { getStrokeObstaclePolygons } from "../../../primitives/getStrokeObstacleBoxes";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { GrievancePoint } from "../GrievanceRemedyRetestTextGeometry";

type PolylinePolygonsOptions = {
  points: readonly GrievancePoint[];
  halfStroke: number;
  closed?: boolean;
};

function _clipPolygonHalfPlane(
  polygon: readonly GrievancePoint[],
  signedDistance: (point: GrievancePoint) => number,
): GrievancePoint[] {
  return polygon.flatMap((currentPoint, index) => {
    const previousPoint =
      polygon[(index - 1 + polygon.length) % polygon.length];
    const currentDistance = signedDistance(currentPoint);
    const previousDistance = signedDistance(previousPoint);
    const isCurrentInside = currentDistance >= -1e-9;
    const isPreviousInside = previousDistance >= -1e-9;
    const denominator = previousDistance - currentDistance;
    const intersectionPoint =
      isCurrentInside !== isPreviousInside && Math.abs(denominator) > 1e-12
        ? {
            x:
              previousPoint.x +
              (previousDistance / denominator) *
                (currentPoint.x - previousPoint.x),
            y:
              previousPoint.y +
              (previousDistance / denominator) *
                (currentPoint.y - previousPoint.y),
          }
        : undefined;
    return [
      ...(intersectionPoint ? [intersectionPoint] : []),
      ...(isCurrentInside ? [currentPoint] : []),
    ];
  });
}

function _getStripBox(
  strip: readonly GrievancePoint[],
  axis: "vertical" | "horizontal",
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  if (strip.length === 0) {
    return [];
  }
  const coordinates = strip.map((point) => {
    return axis === "vertical" ? point.y : point.x;
  });
  return axis === "vertical"
    ? [
        {
          xMin: band.xMin,
          xMax: band.xMax,
          yMin: Math.min(...coordinates),
          yMax: Math.max(...coordinates),
        },
      ]
    : [
        {
          xMin: Math.min(...coordinates),
          xMax: Math.max(...coordinates),
          yMin: band.yMin,
          yMax: band.yMax,
        },
      ];
}

/**
 * Returns convex stroked segment quads plus 4-vertex SVG miter quads (or
 * 3-vertex bevel fallbacks when `1 / sinHalfAngle > 4`) for a butt-capped
 * SVG polyline or closed polygon.
 */
export function getGrievancePolylinePolygons(
  options: Readonly<PolylinePolygonsOptions>,
): Array<readonly GrievancePoint[]> {
  return getStrokeObstaclePolygons(options);
}

/** Slices a convex grievance polygon across both X and Y axes of `band`. */
export function sliceGrievancePolygonForBand(
  points: readonly GrievancePoint[],
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const vertical = _clipPolygonHalfPlane(
    _clipPolygonHalfPlane(points, (point) => {
      return point.x - band.xMin;
    }),
    (point) => {
      return band.xMax - point.x;
    },
  );
  const horizontal = _clipPolygonHalfPlane(
    _clipPolygonHalfPlane(points, (point) => {
      return point.y - band.yMin;
    }),
    (point) => {
      return band.yMax - point.y;
    },
  );
  return [
    ..._getStripBox(vertical, "vertical", band),
    ..._getStripBox(horizontal, "horizontal", band),
  ];
}

/** Slices a grievance circle across both X and Y axes of `band`. */
export function sliceGrievanceCircleForBand(
  centerX: number,
  centerY: number,
  radius: number,
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const deltaX = Math.abs(
    Math.max(band.xMin, Math.min(band.xMax, centerX)) - centerX,
  );
  const deltaY = Math.abs(
    Math.max(band.yMin, Math.min(band.yMax, centerY)) - centerY,
  );
  const chordY =
    deltaX < radius ? Math.sqrt(radius * radius - deltaX * deltaX) : 0;
  const chordX =
    deltaY < radius ? Math.sqrt(radius * radius - deltaY * deltaY) : 0;
  return [
    ...(deltaX < radius
      ? [
          {
            xMin: band.xMin,
            xMax: band.xMax,
            yMin: centerY - chordY,
            yMax: centerY + chordY,
          },
        ]
      : []),
    ...(deltaY < radius
      ? [
          {
            xMin: centerX - chordX,
            xMax: centerX + chordX,
            yMin: band.yMin,
            yMax: band.yMax,
          },
        ]
      : []),
  ];
}
