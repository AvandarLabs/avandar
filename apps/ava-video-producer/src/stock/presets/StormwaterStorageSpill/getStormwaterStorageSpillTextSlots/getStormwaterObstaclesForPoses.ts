import {
  getStormwaterFlowObstacleBoxes,
  getStormwaterKeyBadgeObstacles,
} from "./getStormwaterFlowObstacleBoxes";
import {
  createStormwaterMiterJoinObstacle,
  createStormwaterSegmentObstacle,
} from "./getStormwaterPolylinePolygons";
import type { Input } from "../StormwaterStorageSpill.schema";
import type {
  StormwaterFramePose,
  StormwaterMotionKind,
  StormwaterThemeMetrics,
  StormwaterVolumes,
} from "../StormwaterStorageSpillTextGeometry";
import type { StormwaterObstacle } from "./clearStormwaterObstacleBands";

type StormwaterPosesObstacleOptions = {
  input: Readonly<Input>;
  volumes: Readonly<StormwaterVolumes>;
  poses: readonly StormwaterFramePose[];
  metrics: Readonly<StormwaterThemeMetrics>;
};

const PERSON_SCALE = 42 / 48;

function _getBasinWallObstacles(
  lip: number,
  emphasisHalf: number,
  unitHalf: number,
): StormwaterObstacle[] {
  const boxes = [
    {
      xMin: 40,
      xMax: 340 + emphasisHalf,
      yMin: 230 - emphasisHalf,
      yMax: 230 + emphasisHalf,
    },
    {
      xMin: 340 - emphasisHalf,
      xMax: 340 + emphasisHalf,
      yMin: 230 - emphasisHalf,
      yMax: 380 + emphasisHalf,
    },
    {
      xMin: 340 - emphasisHalf,
      xMax: 620 + emphasisHalf,
      yMin: 380 - emphasisHalf,
      yMax: 380 + emphasisHalf,
    },
    {
      xMin: 620 - emphasisHalf,
      xMax: 620 + emphasisHalf,
      yMin: 230 - emphasisHalf,
      yMax: 380 + emphasisHalf,
    },
    {
      xMin: 620 - emphasisHalf,
      xMax: 920,
      yMin: 230 - emphasisHalf,
      yMax: 230 + emphasisHalf,
    },
    { xMin: 330, xMax: 630, yMin: lip - unitHalf, yMax: lip + unitHalf },
  ];
  return boxes.map((box) => {
    return { shape: "box", box, kind: "shape", motions: [] };
  });
}

function _getInflowObstacles(
  hasInflow: boolean,
  inflowHalf: number,
): StormwaterObstacle[] {
  if (!hasInflow) {
    return [];
  }
  return [
    {
      shape: "box",
      box: {
        xMin: 480 - inflowHalf,
        xMax: 480 + inflowHalf,
        yMin: 135,
        yMax: 225,
      },
      kind: "shape",
      motions: [],
    },
  ];
}

function _getStaticStormwaterObstacles(
  input: Readonly<Input>,
  volumes: Readonly<StormwaterVolumes>,
  hasInflow: boolean,
  metrics: Readonly<StormwaterThemeMetrics>,
): StormwaterObstacle[] {
  const { emphasisHalf, inflowHalf, personHalf, unitHalf } = metrics;
  return [
    ..._getBasinWallObstacles(volumes.lip, emphasisHalf, unitHalf),
    ..._getInflowObstacles(hasInflow, inflowHalf),
    {
      shape: "box",
      box: {
        xMin: 270 - 10 * PERSON_SCALE - personHalf,
        xMax: 270 + 19 * PERSON_SCALE + personHalf,
        yMin: 185 - 21 * PERSON_SCALE - personHalf,
        yMax: 185 + 25 * PERSON_SCALE + personHalf,
      },
      kind: "static",
      motions: [],
    },
    ...createStormwaterSegmentObstacle({
      start: { x: 278, y: 186 },
      end: { x: 302, y: 190 },
      halfStroke: emphasisHalf,
      kind: "shape",
      motions: [],
    }),
    ...getStormwaterKeyBadgeObstacles(input.overflowSide),
  ];
}

function _getHandleObstacles(
  handleY: number,
  handleMotions: readonly StormwaterMotionKind[],
  metrics: Readonly<StormwaterThemeMetrics>,
): StormwaterObstacle[] {
  return [
    {
      shape: "box",
      box: {
        xMin: 330 - metrics.heavyHalf,
        xMax: 330 + metrics.heavyHalf,
        yMin: Math.min(230, handleY),
        yMax: Math.max(230, handleY),
      },
      kind: "shape",
      motions: handleMotions,
    },
    {
      shape: "circle",
      centerX: 330,
      centerY: handleY,
      radius: 4,
      kind: "static",
      motions: handleMotions,
    },
    {
      shape: "circle",
      centerX: 330,
      centerY: handleY,
      radius: 7 + metrics.unitHalf,
      kind: "shape",
      motions: handleMotions,
    },
  ];
}

function _getDetentionWaterObstacles(
  detentionHeight: number,
): StormwaterObstacle[] {
  if (detentionHeight <= 0) {
    return [];
  }
  return [
    {
      shape: "box",
      box: {
        xMin: 340,
        xMax: 620,
        yMin: 380 - detentionHeight,
        yMax: 380,
      },
      kind: "static",
      motions: ["travel"],
    },
  ];
}

function _getDynamicPoseObstacles(
  input: Readonly<Input>,
  volumes: Readonly<StormwaterVolumes>,
  pose: Readonly<StormwaterFramePose>,
  metrics: Readonly<StormwaterThemeMetrics>,
): StormwaterObstacle[] {
  const revealingHandleMotions: readonly StormwaterMotionKind[] =
    Math.abs(pose.handleProgress) > 1e-9 ? ["reveal"] : [];
  const shoulder = { x: 278, y: 186 };
  const elbow = { x: 302, y: 190 };
  const hand = { x: 330, y: pose.handleY };
  return [
    ..._getDetentionWaterObstacles(pose.detentionHeight),
    ...createStormwaterSegmentObstacle({
      start: elbow,
      end: hand,
      halfStroke: metrics.emphasisHalf,
      kind: "shape",
      motions: revealingHandleMotions,
    }),
    ...createStormwaterMiterJoinObstacle({
      vertex: elbow,
      incomingDirection: { x: shoulder.x - elbow.x, y: shoulder.y - elbow.y },
      outgoingDirection: { x: hand.x - elbow.x, y: hand.y - elbow.y },
      halfStroke: metrics.emphasisHalf,
      kind: "shape",
      motions: revealingHandleMotions,
    }),
    ..._getHandleObstacles(pose.handleY, revealingHandleMotions, metrics),
    ...getStormwaterFlowObstacleBoxes({
      overflowSide: input.overflowSide,
      volumes,
      pose,
      emphasisHalf: metrics.emphasisHalf,
    }),
  ];
}

/**
 * Returns deduplicated static and per-pose dynamic obstacles across `poses`
 * in `stormwater-storage-spill`.
 */
export function getStormwaterObstaclesForPoses(
  options: Readonly<StormwaterPosesObstacleOptions>,
): StormwaterObstacle[] {
  const { input, volumes, poses, metrics } = options;
  if (poses.length === 0) {
    return [];
  }
  const hasInflow = poses.some((pose) => {
    return pose.inflowVisible;
  });
  const seenKeys = new Set<string>();
  const dynamicObstacles = poses.flatMap((pose) => {
    const key = [
      pose.handleProgress.toFixed(4),
      pose.outletProgress.toFixed(4),
      pose.spillProgress.toFixed(4),
    ].join(":");
    if (seenKeys.has(key)) {
      return [];
    }
    seenKeys.add(key);
    return _getDynamicPoseObstacles(input, volumes, pose, metrics);
  });
  return [
    ..._getStaticStormwaterObstacles(input, volumes, hasInflow, metrics),
    ...dynamicObstacles,
  ];
}
