import {
  OBSERVATION_UNIT_HALF_STROKE,
  type ObservationFramePose,
  type ObservationTeamPose,
  type ObservationThemeMetrics,
} from "../EnvironmentalObservationGapsTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { makeObservationLayoutFromInput } from "../makeObservationLayoutFromInput";

const TEAM_SCALE = 16 / 48;

function _getTeamBoxes(
  team: Readonly<ObservationTeamPose>,
  metrics: Readonly<ObservationThemeMetrics>,
  offsetY: number,
): StockObstacleBox[] {
  const y = team.y + offsetY;
  const personBox: StockObstacleBox = {
    xMin: team.x - 10 * TEAM_SCALE - metrics.personHalf,
    xMax: team.x + 10 * TEAM_SCALE + metrics.personHalf,
    yMin: y - 21 * TEAM_SCALE - metrics.personHalf,
    yMax: y + 25 * TEAM_SCALE + metrics.personHalf,
  };
  const armBox: StockObstacleBox = {
    xMin: Math.min(team.x + 3, team.handX),
    xMax: Math.max(team.x + 3, team.handX),
    yMin: y - metrics.defaultHalf,
    yMax: y + metrics.defaultHalf,
  };
  const handRadius = Math.max(2, 4 * team.reach);
  const handBox: StockObstacleBox = {
    xMin: team.handX - handRadius,
    xMax: team.handX + handRadius,
    yMin: y - handRadius,
    yMax: y + handRadius,
  };
  return [personBox, armBox, handBox];
}

function _getPoseOuterTileBoxes(
  pose: Readonly<ObservationFramePose>,
  metrics: Readonly<ObservationThemeMetrics>,
): StockObstacleBox[] {
  if (pose.unfold <= 0) {
    return [];
  }
  const half = OBSERVATION_UNIT_HALF_STROKE;
  const tileBox: StockObstacleBox = {
    xMin: 270 - half,
    xMax: 920 + half,
    yMin: 105 + pose.deltaY - half,
    yMax: 405 + pose.deltaY + half,
  };
  if (1 - pose.lift <= 0) {
    return [tileBox];
  }
  const cloudShiftY = pose.deltaY - 14 * pose.lift;
  const cloudRect: StockObstacleBox = {
    xMin: 270,
    xMax: 920,
    yMin: 105 + cloudShiftY,
    yMax: 405 + cloudShiftY,
  };
  const cloudWaveBox: StockObstacleBox = {
    xMin: 285,
    xMax: 905,
    yMin: 150 + cloudShiftY - metrics.cloudStrokeHalf,
    yMax: 310 + cloudShiftY + metrics.cloudStrokeHalf,
  };
  return [tileBox, cloudRect, cloudWaveBox];
}

/** Collects globe, unfolding tile, lifting cloud, and field-team obstacles. */
export function getObservationOuterObstacles(
  input: Readonly<Input>,
  timeline: readonly ObservationFramePose[],
  metrics: Readonly<ObservationThemeMetrics>,
): StockObstacleBox[] {
  const half = OBSERVATION_UNIT_HALF_STROKE;
  const globeBox: StockObstacleBox[] =
    input.context === "globe-and-schematic-tile"
      ? [
          {
            xMin: 115 - 65 - half,
            xMax: 115 + 65 + half,
            yMin: 175 - 65 - half,
            yMax: 175 + 65 + half,
          },
        ]
      : [];
  const dynamicBoxes = timeline.flatMap((pose) => {
    const tileBoxes = _getPoseOuterTileBoxes(pose, metrics);
    const teamBoxes = pose.team?.visible
      ? _getTeamBoxes(pose.team, metrics, 0)
      : [];
    return [...tileBoxes, ...teamBoxes];
  });
  return [...globeBox, ...dynamicBoxes];
}

/** Collects point-check dots and tile-shifted team boxes inside the grid. */
export function getObservationTileInnerObstacles(
  checks: ReturnType<typeof makeObservationLayoutFromInput>["checks"],
  timeline: readonly ObservationFramePose[],
  metrics: Readonly<ObservationThemeMetrics>,
): StockObstacleBox[] {
  const dotRadius = 5 + metrics.hairlineHalf;
  const dotBoxes = checks.map((check) => {
    return {
      xMin: check.x - dotRadius,
      xMax: check.x + dotRadius,
      yMin: check.y - dotRadius,
      yMax: check.y + dotRadius,
    };
  });
  const teamBoxes = timeline.flatMap((pose) => {
    return pose.team?.visible
      ? _getTeamBoxes(pose.team, metrics, -pose.deltaY)
      : [];
  });
  return [...dotBoxes, ...teamBoxes];
}
