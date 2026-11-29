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

type GisPoseObstacleOptions = {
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
  const outlinePolygons =
    input.showLayerOutlines || pose.frame < 108
      ? input.layers.map((layer, index) => {
          const dx = (index === 0 ? -24 : 24) * (1 - pose.registration);
          const dy = (index === 0 ? 18 : -18) * (1 - pose.registration);
          return getGisClosedPolygonObstacles(
            _translatePolygon(layer.polygon, dx, dy),
            metrics.outlineHalf,
          );
        })
      : [];
  const revealPolygons =
    pose.reveal > 0
      ? input.layers.map((layer) => {
          return getGisClosedPolygonObstacles(
            _translatePolygon(layer.polygon, 0, 0),
            metrics.heavyHalf,
          );
        })
      : [];
  const polygons = [...outlinePolygons, ...revealPolygons];
  return {
    boxes: polygons.flatMap((polygon) => {
      return polygon.boxes;
    }),
    segments: polygons.flatMap((polygon) => {
      return polygon.segments;
    }),
  };
}

function _getHouseholdObstacles(
  pose: Readonly<GisFramePose>,
  metrics: Readonly<GisThemeMetrics>,
  minHouseholdIndex: number,
): GisPoseObstacles {
  const badges = pose.badges.slice(minHouseholdIndex);
  const circles: GisCircleObstacle[] = badges.flatMap((badge) => {
    return [
      { cx: badge.mapX, cy: badge.mapY, radius: 3 },
      {
        cx: badge.x,
        cy: badge.y,
        radius: GIS_BADGE_RADIUS + metrics.defaultHalf,
      },
    ];
  });
  const segments: GisStrokedSegment[] = badges.map((badge) => {
    return {
      x1: badge.mapX,
      y1: badge.mapY,
      x2: badge.x,
      y2: badge.y,
      halfStroke: GIS_LEADER_HALF_STROKE,
    };
  });
  return { boxes: [], segments, circles };
}

/** Collects map polygon, bracket, anchor, leader, and badge obstacles. */
export function getGisObstacleBoxes(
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
