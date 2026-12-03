import { getReachedIntervalsFromRoad } from "../getReachedIntervalsFromRoad";
import { getTravelCostsFromInput } from "../getTravelCostsFromInput";
import { createTravelSegmentObstacles } from "./createTravelSegmentObstacles";
import type { Input } from "../TravelTimeNetworkFrontier.schema";
import type {
  TravelFrontierFramePose,
  TravelFrontierMotionKind,
  TravelFrontierThemeMetrics,
} from "../TravelTimeNetworkFrontierTextGeometry";
import type { TravelFrontierObstacle } from "./clearTravelFrontierObstacleBands";

type CostedNode = ReturnType<typeof getTravelCostsFromInput>[number];

const NO_MOTION: readonly TravelFrontierMotionKind[] = [];
const REVEAL_MOTION: readonly TravelFrontierMotionKind[] = ["reveal"];
const REVEAL_AND_TRAVEL: readonly TravelFrontierMotionKind[] = [
  "reveal",
  "travel",
];

function _createMarkerCircle(
  node: Readonly<Input["nodes"][number]>,
  defaultHalf: number,
): TravelFrontierObstacle {
  return {
    shape: "circle",
    centerX: 48 + node.x * 4,
    centerY: 150 + node.y * 3.4,
    radius: 10 + defaultHalf,
    kind: "shape",
    motions: NO_MOTION,
  };
}

function _getReachedObstaclesForRoad(
  road: Readonly<Input["roads"][number]>,
  first: Readonly<CostedNode>,
  second: Readonly<CostedNode>,
  pose: Readonly<TravelFrontierFramePose>,
  reachedHalf: number,
): TravelFrontierObstacle[] {
  const intervals = getReachedIntervalsFromRoad({
    time: pose.time,
    firstCost: first.cost,
    secondCost: second.cost,
    minutes: road.minutes,
  });
  if (intervals.length === 0) {
    return [];
  }
  const x1 = 48 + first.x * 4;
  const y1 = 150 + first.y * 3.4;
  const x2 = 48 + second.x * 4;
  const y2 = 150 + second.y * 3.4;
  const motions =
    Math.abs(pose.travelProgress) > 1e-9 ? REVEAL_AND_TRAVEL : REVEAL_MOTION;
  return intervals.flatMap(([startFraction, endFraction]) => {
    return createTravelSegmentObstacles({
      start: {
        x: x1 + (x2 - x1) * startFraction,
        y: y1 + (y2 - y1) * startFraction,
      },
      end: {
        x: x1 + (x2 - x1) * endFraction,
        y: y1 + (y2 - y1) * endFraction,
      },
      halfStroke: reachedHalf,
      cap: "round",
      kind: "shape",
      motions,
    });
  });
}

function _getRoadObstaclesForPose(
  input: Readonly<Input>,
  nodeById: ReadonlyMap<string, CostedNode>,
  pose: Readonly<TravelFrontierFramePose>,
  metrics: Readonly<TravelFrontierThemeMetrics>,
): TravelFrontierObstacle[] {
  return input.roads.flatMap((road, index) => {
    if (pose.roadOpacity[index] <= 0) {
      return [];
    }
    const first = nodeById.get(road.fromId);
    const second = nodeById.get(road.toId);
    if (!first || !second) {
      return [];
    }
    const baseRoad = createTravelSegmentObstacles({
      start: { x: 48 + first.x * 4, y: 150 + first.y * 3.4 },
      end: { x: 48 + second.x * 4, y: 150 + second.y * 3.4 },
      halfStroke: metrics.emphasisHalf,
      cap: "butt",
      kind: "shape",
      motions: REVEAL_MOTION,
    });
    const reached = _getReachedObstaclesForRoad(
      road,
      first,
      second,
      pose,
      metrics.reachedHalf,
    );
    return [...baseRoad, ...reached];
  });
}

function _getPoseKey(pose: Readonly<TravelFrontierFramePose>): string {
  const opacityFlags = pose.roadOpacity
    .map((opacity) => {
      return opacity > 0 ? "1" : "0";
    })
    .join("");
  return `${pose.time.toFixed(4)}:${Math.abs(pose.travelProgress) > 1e-9 ? 1 : 0}:${opacityFlags}`;
}

/**
 * Returns deduplicated marker circles and exact stroked road obstacles across
 * `poses` for non-marker `travel-time-network-frontier` slots.
 */
export function getTravelFrontierObstaclesForPoses(
  input: Readonly<Input>,
  poses: readonly TravelFrontierFramePose[],
  metrics: Readonly<TravelFrontierThemeMetrics>,
): TravelFrontierObstacle[] {
  if (poses.length === 0) {
    return [];
  }
  const nodeById = new Map(
    getTravelCostsFromInput(input).map((node) => {
      return [node.id, node] as const;
    }),
  );
  const markerObstacles = input.nodes.map((node) => {
    return _createMarkerCircle(node, metrics.defaultHalf);
  });
  const seenKeys = new Set<string>();
  const roadObstacles = poses.flatMap((pose) => {
    const key = _getPoseKey(pose);
    if (seenKeys.has(key)) {
      return [];
    }
    seenKeys.add(key);
    return _getRoadObstaclesForPose(input, nodeById, pose, metrics);
  });
  return [...markerObstacles, ...roadObstacles];
}

/**
 * Returns later-painted destination marker circles (`j > index`) that can
 * occlude marker `index`'s ordinal text.
 */
export function getTravelFrontierLaterMarkerObstacles(
  input: Readonly<Input>,
  index: number,
  metrics: Readonly<TravelFrontierThemeMetrics>,
): TravelFrontierObstacle[] {
  return input.nodes.slice(index + 1).map((node) => {
    return _createMarkerCircle(node, metrics.defaultHalf);
  });
}
