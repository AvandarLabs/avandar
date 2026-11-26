import {
  OBSERVATION_UNIT_HALF_STROKE,
  type ObservationFramePose,
  type ObservationTeamPose,
  type ObservationThemeMetrics,
} from "../EnvironmentalObservationGapsTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { makeObservationLayoutFromInput } from "../makeObservationLayoutFromInput";

/** Exact 2D box or circle obstacle with sketch and motion attribution tags. */
export type ObservationObstacle =
  | Readonly<{
      shape: "box";
      box: StockObstacleBox;
      kind: "box" | "shape" | "plain";
      motion?: ReadonlySet<"travel" | "reveal">;
    }>
  | Readonly<{
      shape: "circle";
      cx: number;
      cy: number;
      radius: number;
      kind: "box" | "shape" | "plain";
      motion?: ReadonlySet<"travel" | "reveal">;
    }>;

const TEAM_SCALE = 16 / 48;
const TEAM_MOTION: ReadonlySet<"travel" | "reveal"> = new Set([
  "travel",
  "reveal",
]);
const TRAVEL_MOTION: ReadonlySet<"travel" | "reveal"> = new Set(["travel"]);
const CLOUD_LEFT_NORMAL = 40 / Math.hypot(65, 40);
const CLOUD_RIGHT_NORMAL = 40 / Math.hypot(35, 40);

function _getTeamObstacles(
  team: ObservationTeamPose,
  metrics: ObservationThemeMetrics,
  offsetY: number,
): ObservationObstacle[] {
  const y = team.y + offsetY;
  const personBox: ObservationObstacle = {
    shape: "box",
    box: {
      xMin: team.x - 10 * TEAM_SCALE - metrics.personHalf,
      xMax: team.x + 10 * TEAM_SCALE + metrics.personHalf,
      yMin: y - 21 * TEAM_SCALE - metrics.personHalf,
      yMax: y + 25 * TEAM_SCALE + metrics.personHalf,
    },
    kind: "plain",
    motion: TEAM_MOTION,
  };
  const armBox: ObservationObstacle = {
    shape: "box",
    box: {
      xMin: Math.min(team.x + 3, team.handX),
      xMax: Math.max(team.x + 3, team.handX),
      yMin: y - metrics.defaultHalf,
      yMax: y + metrics.defaultHalf,
    },
    kind: "shape",
    motion: TEAM_MOTION,
  };
  const handCircle: ObservationObstacle = {
    shape: "circle",
    cx: team.handX,
    cy: y,
    radius: Math.max(2, 4 * team.reach),
    kind: "plain",
    motion: TEAM_MOTION,
  };
  return [personBox, armBox, handCircle];
}

function _getCloudObstacles(
  cloudShiftY: number,
  cloudStrokeHalf: number,
): ObservationObstacle[] {
  return [
    {
      shape: "box",
      box: {
        xMin: 270,
        xMax: 920,
        yMin: 105 + cloudShiftY,
        yMax: 405 + cloudShiftY,
      },
      kind: "plain",
      motion: TRAVEL_MOTION,
    },
    {
      shape: "box",
      box: {
        xMin: 285 - CLOUD_LEFT_NORMAL * cloudStrokeHalf,
        xMax: 905 + CLOUD_RIGHT_NORMAL * cloudStrokeHalf,
        yMin: 150 + cloudShiftY - cloudStrokeHalf,
        yMax: 310 + cloudShiftY + cloudStrokeHalf,
      },
      kind: "shape",
      motion: TRAVEL_MOTION,
    },
  ];
}

function _getPoseOuterTileObstacles(
  pose: ObservationFramePose,
  metrics: ObservationThemeMetrics,
): ObservationObstacle[] {
  if (pose.unfold <= 0) {
    return [];
  }
  const half = OBSERVATION_UNIT_HALF_STROKE;
  const tileBox: ObservationObstacle = {
    shape: "box",
    box: {
      xMin: 270 - half,
      xMax: 920 + half,
      yMin: 105 + pose.deltaY - half,
      yMax: 405 + pose.deltaY + half,
    },
    kind: "box",
    motion: TRAVEL_MOTION,
  };
  if (1 - pose.lift <= 0) {
    return [tileBox];
  }
  const cloudShiftY = pose.deltaY - 14 * pose.lift;
  return [tileBox, ..._getCloudObstacles(cloudShiftY, metrics.cloudStrokeHalf)];
}

/** Collects globe, unfolding tile, lifting cloud, and field-team obstacles. */
export function getObservationOuterObstacles(
  input: Readonly<Input>,
  timeline: readonly ObservationFramePose[],
  metrics: ObservationThemeMetrics,
): ObservationObstacle[] {
  const half = OBSERVATION_UNIT_HALF_STROKE;
  const globeObstacle: ObservationObstacle[] =
    input.context === "globe-and-schematic-tile"
      ? [
          {
            shape: "circle",
            cx: 115,
            cy: 175,
            radius: 65 + half,
            kind: "shape",
          },
        ]
      : [];
  const dynamicObstacles = timeline.flatMap((pose) => {
    const tileObstacles = _getPoseOuterTileObstacles(pose, metrics);
    const teamObstacles = pose.team?.visible
      ? _getTeamObstacles(pose.team, metrics, 0)
      : [];
    return [...tileObstacles, ...teamObstacles];
  });
  return [...globeObstacle, ...dynamicObstacles];
}

/** Collects point-check dots and tile-shifted team boxes inside the grid. */
export function getObservationTileInnerObstacles(
  checks: ReadonlyArray<
    ReturnType<typeof makeObservationLayoutFromInput>["checks"][number]
  >,
  timeline: readonly ObservationFramePose[],
  metrics: ObservationThemeMetrics,
): ObservationObstacle[] {
  const dotRadius = 5 + metrics.hairlineHalf;
  const dotObstacles: ObservationObstacle[] = checks.map((check) => {
    return {
      shape: "circle",
      cx: check.x,
      cy: check.y,
      radius: dotRadius,
      kind: "shape",
    };
  });
  const teamObstacles = timeline.flatMap((pose) => {
    return pose.team?.visible
      ? _getTeamObstacles(pose.team, metrics, -pose.deltaY)
      : [];
  });
  return [...dotObstacles, ...teamObstacles];
}
