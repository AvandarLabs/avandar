import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../StreetShadeInstallation.schema";
import type {
  ShadeFramePose,
  ShadeInstallationAnchor,
  ShadeThemeMetrics,
} from "../StreetShadeInstallationTextGeometry";

type Point2D = {
  x: number;
  y: number;
};

type MiterCornerOptions = {
  before: Readonly<Point2D>;
  vertex: Readonly<Point2D>;
  after: Readonly<Point2D>;
  halfStroke: number;
};

type ShadeObstacleOptions = {
  input: Readonly<Input>;
  anchors: readonly ShadeInstallationAnchor[];
  pose: Readonly<ShadeFramePose>;
  metrics: Readonly<ShadeThemeMetrics>;
};

const SVG_MITER_LIMIT = 4;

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

function _getCanopyBoxes(
  x: number,
  y: number,
  width: number,
  unitHalf: number,
): StockObstacleBox[] {
  // Analytical extrema of the two quadratic Beziers:
  // Top Q(x+w/2, y-16)(x+w, y+18) peaks at t=0.5 -> y + 1.
  // Bottom Q(x+w/2, y+40)(x, y+18) bottoms at t=0.5 -> y + 29.
  const bodyBox: StockObstacleBox = {
    xMin: x - unitHalf,
    xMax: x + width + unitHalf,
    yMin: y + 1 - unitHalf,
    yMax: y + 29 + unitHalf,
  };
  const rightJoinMiter = _getMiterCornerBox({
    before: { x: x + width / 2, y: y - 16 },
    vertex: { x: x + width, y: y + 18 },
    after: { x: x + width / 2, y: y + 40 },
    halfStroke: unitHalf,
  });
  return rightJoinMiter ? [bodyBox, rightJoinMiter] : [bodyBox];
}

function _getInstallationBoxes(
  anchors: readonly ShadeInstallationAnchor[],
  pose: Readonly<ShadeFramePose>,
  metrics: Readonly<ShadeThemeMetrics>,
): StockObstacleBox[] {
  const { hairlineHalf, unitHalf } = metrics;
  return anchors.flatMap((anchor) => {
    const width = pose.installationWidths[anchor.index];
    if (width <= 0) {
      return [];
    }
    const footprintBox: StockObstacleBox = {
      xMin: anchor.x - hairlineHalf,
      xMax: anchor.x + width + hairlineHalf,
      yMin: anchor.y - hairlineHalf,
      yMax: anchor.y + 36 + hairlineHalf,
    };
    const structureBoxes: StockObstacleBox[] =
      anchor.kind === "awning"
        ? [
            {
              xMin: anchor.x - unitHalf,
              xMax: anchor.x + width + unitHalf,
              yMin: anchor.y - unitHalf,
              yMax: anchor.y + 18,
            },
          ]
        : _getCanopyBoxes(anchor.x, anchor.y, width, unitHalf);
    return [footprintBox, ...structureBoxes];
  });
}

/**
 * Returns every visible decorative shape bounding box in
 * `street-shade-installation` for one frame pose, including zone ground bars,
 * scaled footprint strokes, awning/canopy structures, and legend swatches.
 */
export function getShadeObstaclesForPose(
  options: Readonly<ShadeObstacleOptions>,
): StockObstacleBox[] {
  const { input, anchors, pose, metrics } = options;
  const groundBoxes: StockObstacleBox[] = input.zones.map((_zone, index) => {
    const y = 165 + index * 65;
    return {
      xMin: 285 - metrics.unitHalf,
      xMax: 885 + metrics.unitHalf,
      yMin: y - metrics.unitHalf,
      yMax: y + 36 + metrics.unitHalf,
    };
  });
  const swatchBoxes: StockObstacleBox[] = input.installations.map(
    (_item, index) => {
      const x = 45 + index * 225;
      return { xMin: x, xMax: x + 14, yMin: 420, yMax: 434 };
    },
  );
  return [
    ...groundBoxes,
    ..._getInstallationBoxes(anchors, pose, metrics),
    ...swatchBoxes,
  ];
}
