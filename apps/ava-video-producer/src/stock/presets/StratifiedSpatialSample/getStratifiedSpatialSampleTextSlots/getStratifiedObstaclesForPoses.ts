import {
  createStratifiedMiterJoinObstacle,
  createStratifiedSegmentObstacle,
} from "./getStratifiedPolylinePolygons";
import type { Input } from "../StratifiedSpatialSample.schema";
import type {
  StratifiedFramePose,
  StratifiedMotionKind,
  StratifiedThemeMetrics,
} from "../StratifiedSpatialSampleTextGeometry";
import type {
  StratifiedObstacle,
  StratifiedPoint,
} from "./clearStratifiedObstacleBands";

type StratifiedPosesObstacleOptions = {
  input: Readonly<Input>;
  poses: readonly StratifiedFramePose[];
  metrics: Readonly<StratifiedThemeMetrics>;
};

function _getStratumPolygonObstacles(
  polygon: Input["strata"][number]["polygon"],
  outlineHalf: number,
): StratifiedObstacle[] {
  const points: StratifiedPoint[] = polygon.map(([x, y]) => {
    return { x: 70 + x * 4.8, y: 170 + y * 2.7 };
  });
  const count = points.length;
  return points.flatMap((vertex, index) => {
    const before = points[(index - 1 + count) % count];
    const after = points[(index + 1) % count];
    return [
      ...createStratifiedSegmentObstacle({
        start: vertex,
        end: after,
        halfStroke: outlineHalf,
        kind: "shape",
        motions: [],
      }),
      ...createStratifiedMiterJoinObstacle({
        vertex,
        incomingDirection: { x: before.x - vertex.x, y: before.y - vertex.y },
        outgoingDirection: { x: after.x - vertex.x, y: after.y - vertex.y },
        halfStroke: outlineHalf,
        kind: "shape",
        motions: [],
      }),
    ];
  });
}

function _getStaticStratumObstacles(
  input: Readonly<Input>,
  hasBoundary: boolean,
  hasCallout: boolean,
  metrics: Readonly<StratifiedThemeMetrics>,
): StratifiedObstacle[] {
  const frameObstacle: StratifiedObstacle = {
    shape: "box",
    box: { xMin: 60, xMax: 560, yMin: 160, yMax: 450 },
    kind: "static",
    motions: [],
  };
  const boundaryObstacles = hasBoundary
    ? input.strata.flatMap((stratum) => {
        return _getStratumPolygonObstacles(
          stratum.polygon,
          metrics.outlineHalf,
        );
      })
    : [];
  const calloutObstacles = hasCallout
    ? input.strata.flatMap((stratum, index) => {
        const [firstX, firstY] = stratum.polygon[0];
        return createStratifiedSegmentObstacle({
          start: { x: 70 + firstX * 4.8, y: 170 + firstY * 2.7 },
          end: { x: 70 + index * 120, y: 456 },
          halfStroke: metrics.unitHalf,
          kind: "shape",
          motions: [],
        });
      })
    : [];
  return [frameObstacle, ...boundaryObstacles, ...calloutObstacles];
}

function _getStaticSiteObstacles(
  input: Readonly<Input>,
  unitHalf: number,
): StratifiedObstacle[] {
  return input.sites.flatMap((site, index) => {
    const x = 70 + site.x * 4.8;
    const y = 170 + site.y * 2.7;
    const railY = 162 + index * 26;
    return [
      ...createStratifiedSegmentObstacle({
        start: { x, y },
        end: { x: 628, y: railY },
        halfStroke: unitHalf,
        kind: "shape",
        motions: [],
      }),
      {
        shape: "circle",
        centerX: x,
        centerY: y,
        radius: 3,
        kind: "static",
        motions: [],
      },
      {
        shape: "circle",
        centerX: 638,
        centerY: railY,
        radius: 9 + unitHalf,
        kind: "shape",
        motions: [],
        ownerSlotId: `sites.${index}.key`,
      },
    ];
  });
}

function _getDynamicSelectedSiteObstacles(
  input: Readonly<Input>,
  pose: Readonly<StratifiedFramePose>,
  unitHalf: number,
): StratifiedObstacle[] {
  const selectedIds = new Set(input.selectedSiteIds);
  const liftMotions: readonly StratifiedMotionKind[] =
    Math.abs(pose.liftProgress) > 1e-9 ? ["travel"] : [];
  return input.sites.flatMap((site) => {
    if (!selectedIds.has(site.id)) {
      return [];
    }
    const x = 70 + site.x * 4.8;
    const y = 170 + site.y * 2.7;
    const stem: StratifiedObstacle[] =
      Math.abs(pose.selectedLift) > 1e-9
        ? [
            {
              shape: "box",
              box: {
                xMin: x - unitHalf,
                xMax: x + unitHalf,
                yMin: Math.min(y, y - pose.selectedLift),
                yMax: Math.max(y, y - pose.selectedLift),
              },
              kind: "shape",
              motions: liftMotions,
            },
          ]
        : [];
    return [
      ...stem,
      {
        shape: "circle",
        centerX: x,
        centerY: y - pose.selectedLift,
        radius: 5,
        kind: "static",
        motions: liftMotions,
      },
    ];
  });
}

/**
 * Returns deduplicated static and per-pose dynamic obstacles across `poses`
 * in `stratified-spatial-sample`.
 */
export function getStratifiedObstaclesForPoses(
  options: Readonly<StratifiedPosesObstacleOptions>,
): StratifiedObstacle[] {
  const { input, poses, metrics } = options;
  if (poses.length === 0) {
    return [];
  }
  const hasBoundary = poses.some((pose) => {
    return pose.boundaryVisible;
  });
  const hasCallout = poses.some((pose) => {
    return pose.calloutVisible;
  });
  const seenLifts = new Set<string>();
  const dynamicObstacles = poses.flatMap((pose) => {
    const key = pose.liftProgress.toFixed(4);
    if (seenLifts.has(key)) {
      return [];
    }
    seenLifts.add(key);
    return _getDynamicSelectedSiteObstacles(input, pose, metrics.unitHalf);
  });
  return [
    ..._getStaticStratumObstacles(input, hasBoundary, hasCallout, metrics),
    ..._getStaticSiteObstacles(input, metrics.unitHalf),
    ...dynamicObstacles,
  ];
}
