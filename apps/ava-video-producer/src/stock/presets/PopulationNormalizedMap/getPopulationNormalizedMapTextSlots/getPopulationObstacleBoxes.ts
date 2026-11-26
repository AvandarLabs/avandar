import {
  getMiterJoinBox,
  getMiteredPolygonBox,
  type Point2D,
  type PopulationFramePose,
  type PopulationThemeMetrics,
} from "../PopulationNormalizedMapTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../PopulationNormalizedMap.schema";

type PopulationObstacleOptions = {
  input: Readonly<Input>;
  timeline: readonly PopulationFramePose[];
  metrics: Readonly<PopulationThemeMetrics>;
  isVisibleAtFrame: (frame: number) => boolean;
};

const LEGEND_SCALE_BOX: StockObstacleBox = {
  xMin: 40,
  xMax: 280,
  yMin: 100,
  yMax: 112,
};

const MAP_FRAME_BOX: StockObstacleBox = {
  xMin: 40,
  xMax: 570,
  yMin: 155,
  yMax: 460,
};

const LEGEND_DIVIDER_BOX: StockObstacleBox = {
  xMin: 40,
  xMax: 620,
  yMin: 514.5,
  yMax: 515.5,
};

function _projectPolygon(
  polygon: ReadonlyArray<readonly [number, number]>,
  lift: number,
): Point2D[] {
  return polygon.map(([x, y]) => {
    return { x: 55 + x * 5, y: 180 + y * 2.5 - lift };
  });
}

function _getStaticZoneObstacles(
  input: Readonly<Input>,
  unitHalf: number,
): StockObstacleBox[] {
  return input.zones.map((zone) => {
    return getMiteredPolygonBox(_projectPolygon(zone.polygon, 0), unitHalf);
  });
}

function _getConnectorObstacles(
  input: Readonly<Input>,
  unitHalf: number,
): StockObstacleBox[] {
  return input.zones.flatMap((zone, index) => {
    const start: Point2D = {
      x: 55 + zone.polygon[0][0] * 5,
      y: 180 + zone.polygon[0][1] * 2.5,
    };
    const elbowY = 178 + index * 80;
    const elbow: Point2D = { x: 590, y: elbowY };
    const end: Point2D = { x: 627, y: elbowY };
    return [
      getMiterJoinBox(start, elbow, end, unitHalf),
      {
        xMin: 590,
        xMax: 627,
        yMin: elbowY - unitHalf,
        yMax: elbowY + unitHalf,
      },
    ];
  });
}

function _getFractionBarObstacles(
  input: Readonly<Input>,
  unitHalf: number,
): StockObstacleBox[] {
  return input.zones.map((_zone, index) => {
    const barY = 170 + index * 80 + 42;
    return {
      xMin: 640,
      xMax: 735,
      yMin: barY - unitHalf,
      yMax: barY + unitHalf,
    };
  });
}

function _getLiftEnvelopeObstacles(
  input: Readonly<Input>,
  poses: readonly PopulationFramePose[],
  metrics: Readonly<PopulationThemeMetrics>,
): StockObstacleBox[] {
  const maxLift = Math.max(
    0,
    ...poses.map((pose) => {
      return pose.lift;
    }),
  );
  const minLift = Math.min(
    0,
    ...poses.map((pose) => {
      return pose.lift;
    }),
  );
  const lifts = minLift === maxLift ? [maxLift] : [minLift, maxLift];
  return input.zones.flatMap((zone) => {
    return lifts.map((lift) => {
      return getMiteredPolygonBox(
        _projectPolygon(zone.polygon, lift),
        metrics.outlineHalf,
      );
    });
  });
}

/**
 * Returns every static and animated obstacle box for
 * `population-normalized-map` across all visible frames of a slot.
 */
export function getPopulationObstacleBoxes({
  input,
  timeline,
  metrics,
  isVisibleAtFrame,
}: Readonly<PopulationObstacleOptions>): StockObstacleBox[] {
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
  return [
    LEGEND_SCALE_BOX,
    MAP_FRAME_BOX,
    LEGEND_DIVIDER_BOX,
    ..._getStaticZoneObstacles(input, metrics.unitHalf),
    ..._getLiftEnvelopeObstacles(input, visiblePoses, metrics),
    ...(hasConnectors ? _getConnectorObstacles(input, metrics.unitHalf) : []),
    ...(hasFractionBars
      ? _getFractionBarObstacles(input, metrics.unitHalf)
      : []),
  ];
}
