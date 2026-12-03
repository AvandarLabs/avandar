import { prop } from "@avandar/utils";
import { getPopulationPolylinePolygons } from "./getPopulationPolylinePolygons";
import type { Input } from "../PopulationNormalizedMap.schema";
import type {
  PopulationFramePose,
  PopulationMotionKind,
  PopulationObstacle,
  PopulationPoint,
  PopulationThemeMetrics,
} from "../PopulationNormalizedMapTextGeometry";

type PopulationObstacleOptions = {
  input: Readonly<Input>;
  timeline: readonly PopulationFramePose[];
  metrics: Readonly<PopulationThemeMetrics>;
  isVisibleAtFrame: (frame: number) => boolean;
};

const STATIC_MOTIONS: readonly PopulationMotionKind[] = [];
const TRAVEL_MOTIONS: readonly PopulationMotionKind[] = ["travel"];
const ENTRANCE_MOTIONS: readonly PopulationMotionKind[] = ["entrance"];
const REVEAL_MOTIONS: readonly PopulationMotionKind[] = ["reveal"];

const STATIC_BOX_OBSTACLES: readonly PopulationObstacle[] = [
  {
    shape: "box",
    kind: "plain",
    motions: STATIC_MOTIONS,
    box: { xMin: 40, xMax: 280, yMin: 100, yMax: 112 },
  },
  {
    shape: "box",
    kind: "plain",
    motions: STATIC_MOTIONS,
    box: { xMin: 40, xMax: 570, yMin: 155, yMax: 460 },
  },
  {
    shape: "box",
    kind: "shape",
    motions: STATIC_MOTIONS,
    box: { xMin: 40, xMax: 620, yMin: 514.5, yMax: 515.5 },
  },
];

function _projectPolygon(
  polygon: ReadonlyArray<readonly [number, number]>,
  lift: number,
): PopulationPoint[] {
  return polygon.map(([x, y]) => {
    return { x: 55 + x * 5, y: 180 + y * 2.5 - lift };
  });
}

function _createPolygonObstacles(
  points: readonly PopulationPoint[],
  halfStroke: number,
  motions: readonly PopulationMotionKind[],
): PopulationObstacle[] {
  const strokePolygons = getPopulationPolylinePolygons({
    points,
    halfStroke,
    closed: true,
  });
  return [
    { shape: "polygon", kind: "shape", motions, points },
    ...strokePolygons.map((polygon): PopulationObstacle => {
      return { shape: "polygon", kind: "shape", motions, points: polygon };
    }),
  ];
}

function _getConnectorObstacles(
  input: Readonly<Input>,
  unitHalf: number,
): PopulationObstacle[] {
  return input.zones.flatMap((zone, index) => {
    const start: PopulationPoint = {
      x: 55 + zone.polygon[0][0] * 5,
      y: 180 + zone.polygon[0][1] * 2.5,
    };
    const elbowY = 178 + index * 80;
    const polygons = getPopulationPolylinePolygons({
      points: [start, { x: 590, y: elbowY }, { x: 627, y: elbowY }],
      halfStroke: unitHalf,
      closed: false,
    });
    return polygons.map((points): PopulationObstacle => {
      return {
        shape: "polygon",
        kind: "shape",
        motions: ENTRANCE_MOTIONS,
        points,
      };
    });
  });
}

function _getFractionBarObstacles(
  input: Readonly<Input>,
  unitHalf: number,
): PopulationObstacle[] {
  return input.zones.map((_zone, index): PopulationObstacle => {
    const barY = 170 + index * 80 + 42;
    return {
      shape: "box",
      kind: "shape",
      motions: REVEAL_MOTIONS,
      box: {
        xMin: 640,
        xMax: 735,
        yMin: barY - unitHalf,
        yMax: barY + unitHalf,
      },
    };
  });
}

function _getLiftEnvelopeObstacles(
  input: Readonly<Input>,
  poses: readonly PopulationFramePose[],
  metrics: Readonly<PopulationThemeMetrics>,
): PopulationObstacle[] {
  const lifts = poses.map(prop("lift"));
  const minLift = Math.min(...lifts);
  const maxLift = Math.max(...lifts);
  const extrema = minLift === maxLift ? [maxLift] : [minLift, maxLift];
  return input.zones.flatMap((zone) => {
    const firstX = 55 + zone.polygon[0][0] * 5;
    const firstY = 180 + zone.polygon[0][1] * 2.5;
    const tether: PopulationObstacle = {
      shape: "box",
      kind: "shape",
      motions: TRAVEL_MOTIONS,
      box: {
        xMin: firstX - metrics.unitHalf,
        xMax: firstX + metrics.unitHalf,
        yMin: Math.min(firstY, firstY - maxLift, firstY - minLift),
        yMax: Math.max(firstY, firstY - maxLift, firstY - minLift),
      },
    };
    const liftedPolygons = extrema.flatMap((lift) => {
      return _createPolygonObstacles(
        _projectPolygon(zone.polygon, lift),
        metrics.outlineHalf,
        TRAVEL_MOTIONS,
      );
    });
    return [...liftedPolygons, tether];
  });
}

/**
 * Returns every static and animated obstacle for `population-normalized-map`
 * across all visible frames of a slot, tagged by sketch and motion source.
 */
export function getPopulationObstacleBoxes({
  input,
  timeline,
  metrics,
  isVisibleAtFrame,
}: Readonly<PopulationObstacleOptions>): PopulationObstacle[] {
  const visiblePoses = timeline.filter((pose) => {
    return isVisibleAtFrame(pose.frame);
  });
  if (visiblePoses.length === 0) {
    return [];
  }
  const hasConnectors = visiblePoses.some((pose) => {
    return pose.connectorOpacity > 0;
  });
  const hasFractionBars = visiblePoses.some((pose) => {
    return (
      pose.fractionOpacity > 0 &&
      (input.keepFractionsVisible || pose.frame < 108)
    );
  });
  const groundPolygons = input.zones.flatMap((zone) => {
    return _createPolygonObstacles(
      _projectPolygon(zone.polygon, 0),
      metrics.unitHalf,
      STATIC_MOTIONS,
    );
  });
  return [
    ...STATIC_BOX_OBSTACLES,
    ...groundPolygons,
    ..._getLiftEnvelopeObstacles(input, visiblePoses, metrics),
    ...(hasConnectors ? _getConnectorObstacles(input, metrics.unitHalf) : []),
    ...(hasFractionBars
      ? _getFractionBarObstacles(input, metrics.unitHalf)
      : []),
  ];
}
