import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../StratifiedSpatialSample.schema";
import type {
  StratifiedFramePose,
  StratifiedThemeMetrics,
} from "../StratifiedSpatialSampleTextGeometry";

/** Obstacle box optionally owned by a circular site key badge slot. */
export type StratifiedOwnedObstacle = StockObstacleBox &
  Readonly<{
    ownerSlotId?: string;
  }>;

type Point2D = {
  x: number;
  y: number;
};

type SegmentBoxOptions = {
  start: Readonly<Point2D>;
  end: Readonly<Point2D>;
  halfStroke: number;
};

type MiterCornerOptions = {
  before: Readonly<Point2D>;
  vertex: Readonly<Point2D>;
  after: Readonly<Point2D>;
  halfStroke: number;
};

type StratifiedObstacleOptions = {
  input: Readonly<Input>;
  pose: Readonly<StratifiedFramePose>;
  metrics: Readonly<StratifiedThemeMetrics>;
};

const SVG_MITER_LIMIT = 4;

function _getButtSegmentBox(
  options: Readonly<SegmentBoxOptions>,
): StockObstacleBox {
  const { start, end, halfStroke } = options;
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const length = Math.hypot(deltaX, deltaY);
  const offsetX = length > 0 ? (Math.abs(deltaY) / length) * halfStroke : 0;
  const offsetY = length > 0 ? (Math.abs(deltaX) / length) * halfStroke : 0;
  return {
    xMin: Math.min(start.x, end.x) - offsetX,
    xMax: Math.max(start.x, end.x) + offsetX,
    yMin: Math.min(start.y, end.y) - offsetY,
    yMax: Math.max(start.y, end.y) + offsetY,
  };
}

function _getMiterCornerBox(
  options: Readonly<MiterCornerOptions>,
): StockObstacleBox | undefined {
  const { before, vertex, after, halfStroke } = options;
  const incomingX = before.x - vertex.x;
  const incomingY = before.y - vertex.y;
  const outgoingX = after.x - vertex.x;
  const outgoingY = after.y - vertex.y;
  const incomingLength = Math.hypot(incomingX, incomingY);
  const outgoingLength = Math.hypot(outgoingX, outgoingY);
  if (incomingLength === 0 || outgoingLength === 0) {
    return undefined;
  }
  const unitInX = incomingX / incomingLength;
  const unitInY = incomingY / incomingLength;
  const unitOutX = outgoingX / outgoingLength;
  const unitOutY = outgoingY / outgoingLength;
  const bisectorX = -(unitInX + unitOutX);
  const bisectorY = -(unitInY + unitOutY);
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  const sinHalfAngle = Math.hypot(unitInX - unitOutX, unitInY - unitOutY) / 2;
  if (
    bisectorLength <= 0 ||
    sinHalfAngle <= 0 ||
    1 / sinHalfAngle > SVG_MITER_LIMIT
  ) {
    return undefined;
  }
  const miterDistance = halfStroke / sinHalfAngle;
  const tipX = vertex.x + (bisectorX / bisectorLength) * miterDistance;
  const tipY = vertex.y + (bisectorY / bisectorLength) * miterDistance;
  return {
    xMin: Math.min(vertex.x, tipX),
    xMax: Math.max(vertex.x, tipX),
    yMin: Math.min(vertex.y, tipY),
    yMax: Math.max(vertex.y, tipY),
  };
}

function _getStratumPolygonBoxes(
  polygon: Input["strata"][number]["polygon"],
  outlineHalf: number,
): StockObstacleBox[] {
  const points: Point2D[] = polygon.map(([x, y]) => {
    return { x: 70 + x * 4.8, y: 170 + y * 2.7 };
  });
  const count = points.length;
  return points.flatMap((vertex, index) => {
    const before = points[(index - 1 + count) % count];
    const after = points[(index + 1) % count];
    const edge = _getButtSegmentBox({
      start: vertex,
      end: after,
      halfStroke: outlineHalf,
    });
    const miter = _getMiterCornerBox({
      before,
      vertex,
      after,
      halfStroke: outlineHalf,
    });
    return miter ? [edge, miter] : [edge];
  });
}

function _getStratumBoxes(
  input: Readonly<Input>,
  pose: Readonly<StratifiedFramePose>,
  metrics: Readonly<StratifiedThemeMetrics>,
): StockObstacleBox[] {
  const frameBox: StockObstacleBox = {
    xMin: 60,
    xMax: 560,
    yMin: 160,
    yMax: 450,
  };
  const boundaryBoxes = pose.boundaryVisible
    ? input.strata.flatMap((stratum) => {
        return _getStratumPolygonBoxes(stratum.polygon, metrics.outlineHalf);
      })
    : [];
  const calloutBoxes = pose.calloutVisible
    ? input.strata.map((stratum, index) => {
        const [firstX, firstY] = stratum.polygon[0];
        return _getButtSegmentBox({
          start: { x: 70 + firstX * 4.8, y: 170 + firstY * 2.7 },
          end: { x: 70 + index * 120, y: 456 },
          halfStroke: metrics.unitHalf,
        });
      })
    : [];
  return [frameBox, ...boundaryBoxes, ...calloutBoxes];
}

function _getSiteBoxes(
  input: Readonly<Input>,
  pose: Readonly<StratifiedFramePose>,
  unitHalf: number,
): StratifiedOwnedObstacle[] {
  const selectedIds = new Set(input.selectedSiteIds);
  return input.sites.flatMap((site, index) => {
    const x = 70 + site.x * 4.8;
    const y = 170 + site.y * 2.7;
    const railY = 162 + index * 26;
    const selected = selectedIds.has(site.id);
    const lift = selected ? pose.selectedLift : 0;
    const radius = selected ? 5 : 3;
    const stemBoxes: StratifiedOwnedObstacle[] =
      lift > 0
        ? [
            {
              xMin: x - unitHalf,
              xMax: x + unitHalf,
              yMin: y - lift,
              yMax: y,
            },
          ]
        : [];
    return [
      _getButtSegmentBox({
        start: { x, y },
        end: { x: 628, y: railY },
        halfStroke: unitHalf,
      }),
      { xMin: x - 3, xMax: x + 3, yMin: y - 3, yMax: y + 3 },
      ...stemBoxes,
      {
        xMin: x - radius,
        xMax: x + radius,
        yMin: y - lift - radius,
        yMax: y - lift + radius,
      },
      {
        ownerSlotId: `sites.${index}.key`,
        xMin: 638 - 9 - unitHalf,
        xMax: 638 + 9 + unitHalf,
        yMin: railY - 9 - unitHalf,
        yMax: railY + 9 + unitHalf,
      },
    ];
  });
}

/**
 * Returns every visible decorative shape bounding box in
 * `stratified-spatial-sample` for one frame pose, including map frame,
 * stratum polygon miters, callout leaders, site stems, and site key circles.
 */
export function getStratifiedObstaclesForPose(
  options: Readonly<StratifiedObstacleOptions>,
): StratifiedOwnedObstacle[] {
  const { input, pose, metrics } = options;
  return [
    ..._getStratumBoxes(input, pose, metrics),
    ..._getSiteBoxes(input, pose, metrics.unitHalf),
  ];
}
