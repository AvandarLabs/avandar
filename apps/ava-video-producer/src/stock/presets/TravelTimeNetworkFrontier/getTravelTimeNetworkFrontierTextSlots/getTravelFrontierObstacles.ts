import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../TravelTimeNetworkFrontier.schema";
import type { TravelFrontierThemeMetrics } from "../TravelTimeNetworkFrontierTextGeometry";

function _getMarkerOuterBox(
  node: Readonly<Input["nodes"][number]>,
  defaultHalf: number,
): StockObstacleBox {
  const cx = 48 + node.x * 4;
  const cy = 150 + node.y * 3.4;
  const radius = 10 + defaultHalf;
  return {
    xMin: cx - radius,
    xMax: cx + radius,
    yMin: cy - radius,
    yMax: cy + radius,
  };
}

function _getRoadOuterBox(
  first: Readonly<Input["nodes"][number]>,
  second: Readonly<Input["nodes"][number]>,
  half: number,
): StockObstacleBox {
  const x1 = 48 + first.x * 4;
  const y1 = 150 + first.y * 3.4;
  const x2 = 48 + second.x * 4;
  const y2 = 150 + second.y * 3.4;
  return {
    xMin: Math.min(x1, x2) - half,
    xMax: Math.max(x1, x2) + half,
    yMin: Math.min(y1, y2) - half,
    yMax: Math.max(y1, y2) + half,
  };
}

/**
 * Returns outer bounding boxes of all map markers and roads for non-marker
 * `travel-time-network-frontier` slots.
 */
export function getTravelFrontierMapObstacles(
  input: Readonly<Input>,
  metrics: Readonly<TravelFrontierThemeMetrics>,
): StockObstacleBox[] {
  const roadHalf = Math.max(metrics.emphasisHalf, metrics.reachedHalf);
  const markerBoxes = input.nodes.map((node) => {
    return _getMarkerOuterBox(node, metrics.defaultHalf);
  });
  const roadBoxes = input.roads.flatMap((road) => {
    const first = input.nodes.find((node) => {
      return node.id === road.fromId;
    });
    const second = input.nodes.find((node) => {
      return node.id === road.toId;
    });
    return first && second ? [_getRoadOuterBox(first, second, roadHalf)] : [];
  });
  return [...markerBoxes, ...roadBoxes];
}

/**
 * Returns outer boxes of later-painted destination markers (`j > index`)
 * that can occlude marker `index`'s ordinal text.
 */
export function getTravelFrontierLaterMarkerObstacles(
  input: Readonly<Input>,
  index: number,
  metrics: Readonly<TravelFrontierThemeMetrics>,
): StockObstacleBox[] {
  return input.nodes.slice(index + 1).map((node) => {
    return _getMarkerOuterBox(node, metrics.defaultHalf);
  });
}
