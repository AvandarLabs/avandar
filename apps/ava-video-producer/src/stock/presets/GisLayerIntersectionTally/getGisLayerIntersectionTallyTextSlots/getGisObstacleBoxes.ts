import {
  getGisMapPoint,
  GIS_BADGE_RADIUS,
  GIS_LEADER_HALF_STROKE,
  type GisFramePose,
  type GisPoint,
  type GisThemeMetrics,
} from "../GisLayerIntersectionTallyTextGeometry";
import {
  getGisClosedPolygonObstacles,
  type GisCircleObstacle,
  type GisPoseObstacles,
  type GisStrokedSegment,
} from "./getGisSegmentObstacles";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../GisLayerIntersectionTally.schema";

/** Options selecting which GIS shapes act as obstacles at one frame pose. */
export type GisPoseObstacleOptions = {
  input: Input;
  pose: GisFramePose;
  metrics: GisThemeMetrics;
  includeBackgroundLayers: boolean;
  minHouseholdIndex: number;
};

function _getCountingBracketBoxes(defaultHalf: number): StockObstacleBox[] {
  return [
    {
      xMin: 555 - defaultHalf,
      xMax: 565,
      yMin: 155 - defaultHalf,
      yMax: 155 + defaultHalf,
    },
    {
      xMin: 555 - defaultHalf,
      xMax: 555 + defaultHalf,
      yMin: 155 - defaultHalf,
      yMax: 510 + defaultHalf,
    },
    {
      xMin: 555 - defaultHalf,
      xMax: 565,
      yMin: 510 - defaultHalf,
      yMax: 510 + defaultHalf,
    },
  ];
}

function _translatePolygon(
  polygon: ReadonlyArray<readonly [number, number]>,
  dx: number,
  dy: number,
): GisPoint[] {
  return polygon.map(([rawX, rawY]) => {
    const point = getGisMapPoint(rawX, rawY);
    return { x: point.x + dx, y: point.y + dy };
  });
}

function _getLayerStrokeObstacles(
  input: Readonly<Input>,
  pose: Readonly<GisFramePose>,
  metrics: Readonly<GisThemeMetrics>,
): Pick<GisPoseObstacles, "boxes" | "segments"> {
  const boxes: StockObstacleBox[] = [];
  const segments: GisStrokedSegment[] = [];
  if (input.showLayerOutlines || pose.frame < 108) {
    input.layers.forEach((layer, index) => {
      const dx = (index === 0 ? -24 : 24) * (1 - pose.registration);
      const dy = (index === 0 ? 18 : -18) * (1 - pose.registration);
      const poly = getGisClosedPolygonObstacles(
        _translatePolygon(layer.polygon, dx, dy),
        metrics.outlineHalf,
      );
      boxes.push(...poly.boxes);
      segments.push(...poly.segments);
    });
  }
  if (pose.reveal > 0) {
    input.layers.forEach((layer) => {
      const poly = getGisClosedPolygonObstacles(
        _translatePolygon(layer.polygon, 0, 0),
        metrics.heavyHalf,
      );
      boxes.push(...poly.boxes);
      segments.push(...poly.segments);
    });
  }
  return { boxes, segments };
}

function _getHouseholdObstacles(
  pose: Readonly<GisFramePose>,
  metrics: Readonly<GisThemeMetrics>,
  minHouseholdIndex: number,
): GisPoseObstacles {
  const boxes: StockObstacleBox[] = [];
  const segments: GisStrokedSegment[] = [];
  const circles: GisCircleObstacle[] = [];
  pose.badges.slice(minHouseholdIndex).forEach((badge) => {
    circles.push(
      { cx: badge.mapX, cy: badge.mapY, radius: 3 },
      {
        cx: badge.x,
        cy: badge.y,
        radius: GIS_BADGE_RADIUS + metrics.defaultHalf,
      },
    );
    segments.push({
      x1: badge.mapX,
      y1: badge.mapY,
      x2: badge.x,
      y2: badge.y,
      halfStroke: GIS_LEADER_HALF_STROKE,
    });
  });
  return { boxes, segments, circles };
}

/** Collects map polygon, bracket, anchor, leader, and badge obstacles. */
export function getGisObstaclesForPose(
  options: Readonly<GisPoseObstacleOptions>,
): GisPoseObstacles {
  const { input, pose, metrics, includeBackgroundLayers, minHouseholdIndex } =
    options;
  const households = _getHouseholdObstacles(pose, metrics, minHouseholdIndex);
  if (!includeBackgroundLayers) {
    return households;
  }
  const layers = _getLayerStrokeObstacles(input, pose, metrics);
  return {
    boxes: [
      ..._getCountingBracketBoxes(metrics.defaultHalf),
      ...layers.boxes,
      ...households.boxes,
    ],
    segments: [...layers.segments, ...households.segments],
    circles: households.circles,
  };
}
