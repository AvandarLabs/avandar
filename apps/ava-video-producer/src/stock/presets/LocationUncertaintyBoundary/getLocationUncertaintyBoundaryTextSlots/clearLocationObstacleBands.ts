import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { LocationPoint } from "../LocationUncertaintyBoundaryTextGeometry";
import type { LocationObstacle } from "./getLocationObstacleBoxes";

function _createEdgesFromRect(
  rect: Readonly<StockTextRectangle>,
): StockBoundsEdges {
  return {
    left: rect.x,
    top: rect.y,
    right: rect.x + rect.width,
    bottom: rect.y + rect.height,
  };
}

function _clipPolygonHalfPlane(
  polygon: readonly LocationPoint[],
  signedDistance: (point: LocationPoint) => number,
): LocationPoint[] {
  if (polygon.length === 0) {
    return [];
  }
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

function _getPolygonStripBox(
  strip: readonly LocationPoint[],
  axis: "vertical" | "horizontal",
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  if (strip.length === 0) {
    return [];
  }
  if (axis === "vertical") {
    const ys = strip.map((point) => {
      return point.y;
    });
    return [
      {
        xMin: band.xMin,
        xMax: band.xMax,
        yMin: Math.min(...ys),
        yMax: Math.max(...ys),
      },
    ];
  }
  const xs = strip.map((point) => {
    return point.x;
  });
  return [
    {
      xMin: Math.min(...xs),
      xMax: Math.max(...xs),
      yMin: band.yMin,
      yMax: band.yMax,
    },
  ];
}

function _slicePolygonForBand(
  points: readonly LocationPoint[],
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const xs = points.map((point) => {
    return point.x;
  });
  const ys = points.map((point) => {
    return point.y;
  });
  const overlapsX = Math.max(...xs) > band.xMin && Math.min(...xs) < band.xMax;
  const overlapsY = Math.max(...ys) > band.yMin && Math.min(...ys) < band.yMax;
  const verticalStrip = overlapsX
    ? _clipPolygonHalfPlane(
        _clipPolygonHalfPlane(points, (point) => {
          return point.x - band.xMin;
        }),
        (point) => {
          return band.xMax - point.x;
        },
      )
    : [];
  const horizontalStrip = overlapsY
    ? _clipPolygonHalfPlane(
        _clipPolygonHalfPlane(points, (point) => {
          return point.y - band.yMin;
        }),
        (point) => {
          return band.yMax - point.y;
        },
      )
    : [];
  return [
    ..._getPolygonStripBox(verticalStrip, "vertical", band),
    ..._getPolygonStripBox(horizontalStrip, "horizontal", band),
  ];
}

function _sliceCircleForBand(
  cx: number,
  cy: number,
  radius: number,
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const deltaX = Math.abs(Math.max(band.xMin, Math.min(band.xMax, cx)) - cx);
  const deltaY = Math.abs(Math.max(band.yMin, Math.min(band.yMax, cy)) - cy);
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
            yMin: cy - chordY,
            yMax: cy + chordY,
          },
        ]
      : []),
    ...(deltaY < radius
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

/** Checks whether `categoryRect` hits a tightened edge of `allRect`. */
export function doesCategoryContributeToEdge(
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  categoryRect: Readonly<StockTextRectangle>,
): boolean {
  const baseEdges = _createEdgesFromRect(baseRect);
  const allEdges = _createEdgesFromRect(allRect);
  const categoryEdges = _createEdgesFromRect(categoryRect);
  return (
    (allEdges.left > baseEdges.left + 1e-6 &&
      Math.abs(categoryEdges.left - allEdges.left) < 1e-6) ||
    (allEdges.top > baseEdges.top + 1e-6 &&
      Math.abs(categoryEdges.top - allEdges.top) < 1e-6) ||
    (allEdges.right < baseEdges.right - 1e-6 &&
      Math.abs(categoryEdges.right - allEdges.right) < 1e-6) ||
    (allEdges.bottom < baseEdges.bottom - 1e-6 &&
      Math.abs(categoryEdges.bottom - allEdges.bottom) < 1e-6)
  );
}

/** Tightens `baseRect` against dual-axis clipped boxes, polygons, and discs. */
export function clearLocationObstacleBands(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly LocationObstacle[],
): StockTextRectangle {
  if (bands.length === 0 || obstacles.length === 0) {
    return baseRect;
  }
  return bands.reduce<StockTextRectangle>((currentRect, band) => {
    const slicedBoxes = obstacles.flatMap((obstacle) => {
      if (obstacle.shape === "box") {
        return [obstacle.box];
      }
      return obstacle.shape === "circle"
        ? _sliceCircleForBand(obstacle.cx, obstacle.cy, obstacle.radius, band)
        : _slicePolygonForBand(obstacle.points, band);
    });
    return getBoundsClearedOfObstacles({
      bands: [band],
      initial: _createEdgesFromRect(currentRect),
      obstacles: slicedBoxes,
    });
  }, baseRect);
}

/** Extracts the numeric district index from a district slot id, if any. */
export function getDistrictIndexFromSlotId(slotId: string): number | undefined {
  const match = slotId.match(/^districts\.(\d+)\.(index|label)$/);
  return match ? Number(match[1]) : undefined;
}

/** Extracts the numeric row index from an assignment slot id, if any. */
export function getAssignmentRowIndexFromSlotId(
  slotId: string,
): number | undefined {
  const match = slotId.match(/^assignments\.(\d+)\.(rowIndex|label|district)$/);
  return match ? Number(match[1]) : undefined;
}

/** Returns `true` when `slot` carries visible non-whitespace text. */
export function hasVisibleLocationText(slot: Readonly<TextSlot>): boolean {
  return slot.policy !== "single-line" && slot.text.trim().length > 0;
}

/** Converts one painted slot into a plain obstacle box when non-empty. */
export function toPlainLocationTextObstacle(
  paint: Readonly<StockObstacleBox> | undefined,
  motion?: "reveal",
): LocationObstacle[] {
  return paint
    ? [
        {
          shape: "box",
          box: {
            xMin: paint.xMin,
            xMax: paint.xMax,
            yMin: paint.yMin,
            yMax: paint.yMax,
          },
          kind: "plain",
          motion,
        },
      ]
    : [];
}

/** Shifts obstacle primitives vertically by `offsetY` for moving frames. */
export function shiftLocationObstaclesY(
  obstacles: readonly LocationObstacle[],
  offsetY: number,
): LocationObstacle[] {
  if (offsetY === 0) {
    return [...obstacles];
  }
  return obstacles.map((obstacle) => {
    if (obstacle.shape === "box") {
      const { xMin, xMax, yMin, yMax } = obstacle.box;
      return {
        ...obstacle,
        box: { xMin, xMax, yMin: yMin + offsetY, yMax: yMax + offsetY },
      };
    }
    if (obstacle.shape === "circle") {
      return { ...obstacle, cy: obstacle.cy + offsetY };
    }
    return {
      ...obstacle,
      points: obstacle.points.map((point) => {
        return { x: point.x, y: point.y + offsetY };
      }),
    };
  });
}
