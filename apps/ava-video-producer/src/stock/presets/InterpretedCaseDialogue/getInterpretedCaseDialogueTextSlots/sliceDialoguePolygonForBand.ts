import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { DialoguePoint } from "../InterpretedCaseDialogueTextGeometry";

function _clipPolygonHalfPlane(
  polygon: readonly DialoguePoint[],
  signedDistance: (point: DialoguePoint) => number,
): DialoguePoint[] {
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
  strip: readonly DialoguePoint[],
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

/** Slices a convex dialogue gesture polygon across both X and Y axes. */
export function sliceDialoguePolygonForBand(
  points: readonly DialoguePoint[],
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
