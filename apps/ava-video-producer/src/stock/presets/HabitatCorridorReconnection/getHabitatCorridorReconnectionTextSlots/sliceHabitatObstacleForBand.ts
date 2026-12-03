import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { HabitatPoint } from "../HabitatCorridorReconnectionTextGeometry";
import type { HabitatObstacle } from "./getHabitatObstacleBoxes";

function _clipPolygonHalfPlane(
  polygon: readonly HabitatPoint[],
  signedDistance: (point: HabitatPoint) => number,
): HabitatPoint[] {
  return polygon.flatMap((current, index) => {
    const prior = polygon[(index - 1 + polygon.length) % polygon.length];
    const currentDist = signedDistance(current);
    const priorDist = signedDistance(prior);
    const currentInside = currentDist >= -1e-9;
    const priorInside = priorDist >= -1e-9;
    const denominator = priorDist - currentDist;
    const intersection =
      currentInside !== priorInside && Math.abs(denominator) > 1e-12
        ? {
            x: prior.x + (priorDist / denominator) * (current.x - prior.x),
            y: prior.y + (priorDist / denominator) * (current.y - prior.y),
          }
        : undefined;
    return [
      ...(intersection ? [intersection] : []),
      ...(currentInside ? [current] : []),
    ];
  });
}

function _getStripBox(
  strip: readonly HabitatPoint[],
  axis: "vertical" | "horizontal",
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  if (strip.length === 0) {
    return [];
  }
  const values = strip.map((point) => {
    return axis === "vertical" ? point.y : point.x;
  });
  return axis === "vertical"
    ? [
        {
          xMin: band.xMin,
          xMax: band.xMax,
          yMin: Math.min(...values),
          yMax: Math.max(...values),
        },
      ]
    : [
        {
          xMin: Math.min(...values),
          xMax: Math.max(...values),
          yMin: band.yMin,
          yMax: band.yMax,
        },
      ];
}

function _slicePolygonForBand(
  points: readonly HabitatPoint[],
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

function _sliceEllipseForBand(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const deltaX = Math.abs(Math.max(band.xMin, Math.min(band.xMax, cx)) - cx);
  const deltaY = Math.abs(Math.max(band.yMin, Math.min(band.yMax, cy)) - cy);
  const ratioX = rx > 0 ? deltaX / rx : 1;
  const ratioY = ry > 0 ? deltaY / ry : 1;
  const chordY = ratioX < 1 ? ry * Math.sqrt(1 - ratioX * ratioX) : 0;
  const chordX = ratioY < 1 ? rx * Math.sqrt(1 - ratioY * ratioY) : 0;
  return [
    ...(ratioX < 1
      ? [
          {
            xMin: band.xMin,
            xMax: band.xMax,
            yMin: cy - chordY,
            yMax: cy + chordY,
          },
        ]
      : []),
    ...(ratioY < 1
      ? [
          {
            xMin: cx - chordX,
            xMax: cx + chordX,
            yMin: band.yMin,
            yMax: band.yMax,
          },
        ]
      : []),
  ];
}

/** Slices one habitat obstacle primitive across both axes of `band`. */
export function sliceHabitatObstacleForBand(
  obstacle: HabitatObstacle,
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  if (obstacle.shape === "box") {
    return [obstacle.box];
  }
  if (obstacle.shape === "circle") {
    return _sliceEllipseForBand(
      obstacle.cx,
      obstacle.cy,
      obstacle.radius,
      obstacle.radius,
      band,
    );
  }
  return obstacle.shape === "ellipse"
    ? _sliceEllipseForBand(
        obstacle.cx,
        obstacle.cy,
        obstacle.rx,
        obstacle.ry,
        band,
      )
    : _slicePolygonForBand(obstacle.points, band);
}
