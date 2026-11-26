import {
  getSegmentObstaclesForBands,
  type FootprintBox,
  type ParcelFramePose,
  type ParcelThemeMetrics,
} from "../ParcelSetbackInsetTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../ParcelSetbackInset.schema";

type ParcelObstacleOptions = {
  input: Readonly<Input>;
  timeline: readonly ParcelFramePose[];
  metrics: Readonly<ParcelThemeMetrics>;
  bands: readonly StockSlotLineBox[];
};

function _createRectObstacle(
  rect: Readonly<FootprintBox>,
  halfStroke: number,
): StockObstacleBox {
  return {
    xMin: rect.x - halfStroke,
    xMax: rect.x + rect.width + halfStroke,
    yMin: rect.y - halfStroke,
    yMax: rect.y + rect.height + halfStroke,
  };
}

function _createTickObstacles(
  rect: Readonly<FootprintBox>,
  side: "outside" | "inside",
  tickHalf: number,
): StockObstacleBox[] {
  const offset = side === "outside" ? -9 : 3;
  return [
    {
      xMin: rect.x - tickHalf,
      xMax: rect.x + rect.width + tickHalf,
      yMin: rect.y + offset - 4,
      yMax: rect.y + offset + 4,
    },
    {
      xMin: rect.x + offset - 4,
      xMax: rect.x + offset + 4,
      yMin: rect.y - tickHalf,
      yMax: rect.y + rect.height + tickHalf,
    },
  ];
}

function _getStaticParcelObstacles(
  input: Readonly<Input>,
  firstPose: Readonly<ParcelFramePose>,
  metrics: Readonly<ParcelThemeMetrics>,
  bands: readonly StockSlotLineBox[],
): StockObstacleBox[] {
  return firstPose.parcels.flatMap((geometry, index) => {
    const leaderObstacles = getSegmentObstaclesForBands(
      {
        x1: geometry.original.x,
        y1: geometry.original.y,
        x2: 620,
        y2: 168 + index * 140,
        halfWidth: metrics.leaderHalf,
      },
      bands,
    );
    return [
      _createRectObstacle(geometry.original, metrics.outlineHalf),
      ...leaderObstacles,
      ...(input.showDimensions
        ? _createTickObstacles(geometry.original, "outside", metrics.tickHalf)
        : []),
    ];
  });
}

function _getPoseDynamicObstacles(
  input: Readonly<Input>,
  pose: Readonly<ParcelFramePose>,
  metrics: Readonly<ParcelThemeMetrics>,
): StockObstacleBox[] {
  const insetObstacles = pose.parcels.flatMap((geometry) => {
    if (geometry.inset.width <= 0 || geometry.inset.height <= 0) {
      return [];
    }
    return [
      _createRectObstacle(geometry.inset, metrics.outlineHalf),
      ...(input.showDimensions
        ? _createTickObstacles(geometry.inset, "inside", metrics.tickHalf)
        : []),
    ];
  });
  if (pose.footprintOpacity <= 0) {
    return insetObstacles;
  }
  return [
    ...insetObstacles,
    _createRectObstacle(pose.footprint, metrics.defaultHalf),
    ...(input.showDimensions
      ? _createTickObstacles(pose.footprint, "inside", metrics.tickHalf)
      : []),
  ];
}

/**
 * Returns every static and animated obstacle box for `parcel-setback-inset`
 * across the 180-frame timeline, including parcels, ticks, leaders, and the
 * lowering structure footprint.
 */
export function getParcelObstacleBoxes({
  input,
  timeline,
  metrics,
  bands,
}: Readonly<ParcelObstacleOptions>): StockObstacleBox[] {
  const firstPose = timeline[0];
  if (!firstPose) {
    return [];
  }
  return [
    ..._getStaticParcelObstacles(input, firstPose, metrics, bands),
    ...timeline.flatMap((pose) => {
      return _getPoseDynamicObstacles(input, pose, metrics);
    }),
  ];
}
