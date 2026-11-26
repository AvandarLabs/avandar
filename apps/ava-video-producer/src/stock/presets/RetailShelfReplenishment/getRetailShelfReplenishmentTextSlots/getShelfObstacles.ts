import {
  SHELF_UNIT_HALF_STROKE,
  type ShelfActorPose,
  type ShelfFramePose,
  type ShelfThemeMetrics,
} from "../RetailShelfReplenishmentTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../RetailShelfReplenishment.schema";

function _getShelfMiterOutset(
  options: Readonly<{
    inX: number;
    inY: number;
    outX: number;
    outY: number;
    halfStroke: number;
  }>,
): number {
  const { inX, inY, outX, outY, halfStroke } = options;
  const inLen = Math.hypot(inX, inY);
  const outLen = Math.hypot(outX, outY);
  if (inLen === 0 || outLen === 0) {
    return halfStroke;
  }
  const sinHalfAngle =
    Math.hypot(inX / inLen - outX / outLen, inY / inLen - outY / outLen) / 2;
  return sinHalfAngle > 0 && 1 / sinHalfAngle <= 4
    ? halfStroke / sinHalfAngle
    : halfStroke;
}

function _getActorObstacles(
  actor: Readonly<ShelfActorPose>,
  isWorker: boolean,
  metrics: Readonly<ShelfThemeMetrics>,
): StockObstacleBox[] {
  const { personHalf, emphasisHalf } = metrics;
  const scale = 40 / 48;
  const elbowX = (actor.x + actor.handX) / 2;
  const elbowY = actor.handY + 16;
  const elbowMiter = _getShelfMiterOutset({
    inX: elbowX - actor.x,
    inY: elbowY - actor.y,
    outX: actor.handX - elbowX,
    outY: actor.handY - elbowY,
    halfStroke: emphasisHalf,
  });
  return [
    {
      xMin: actor.x - 10 * scale - personHalf,
      xMax: actor.x + (isWorker ? 19 : 10) * scale + personHalf,
      yMin: actor.y - 21 * scale - personHalf,
      yMax: actor.y + 25 * scale + personHalf,
    },
    {
      xMin: Math.min(actor.x, elbowX, actor.handX) - elbowMiter,
      xMax: Math.max(actor.x, elbowX, actor.handX) + elbowMiter,
      yMin: Math.min(actor.y, elbowY, actor.handY) - emphasisHalf,
      yMax: Math.max(actor.y, elbowY, actor.handY) + elbowMiter,
    },
    {
      xMin: actor.handX - 3.5,
      xMax: actor.handX + 3.5,
      yMin: actor.handY - 3.5,
      yMax: actor.handY + 3.5,
    },
  ];
}

/** Returns stroked shelf rail, slot guide, counter, and basket obstacles. */
export function getShelfStaticObstacles(
  input: Readonly<Input>,
  metrics: Readonly<ShelfThemeMetrics>,
): StockObstacleBox[] {
  const { defaultHalf, emphasisHalf, heavyHalf } = metrics;
  const basketCornerMiter = _getShelfMiterOutset({
    inX: 10,
    inY: 35,
    outX: 120,
    outY: 0,
    halfStroke: defaultHalf,
  });
  const shelfRails = input.goods.flatMap((good, index) => {
    const baseY = 221 + index * 105;
    const guides = Array.from(
      { length: good.openingUnits + good.incomingUnits },
      (_unused, slotIndex) => {
        return {
          xMin: 166 + slotIndex * 56 - SHELF_UNIT_HALF_STROKE,
          xMax: 194 + slotIndex * 56 + SHELF_UNIT_HALF_STROKE,
          yMin: 183 + index * 105 - SHELF_UNIT_HALF_STROKE,
          yMax: 217 + index * 105 + SHELF_UNIT_HALF_STROKE,
        };
      },
    );
    return [
      {
        xMin: 155 - emphasisHalf,
        xMax: 480,
        yMin: baseY - emphasisHalf,
        yMax: baseY + emphasisHalf,
      },
      {
        xMin: 155 - emphasisHalf,
        xMax: 155 + emphasisHalf,
        yMin: 187 + index * 105,
        yMax: baseY + emphasisHalf,
      },
      ...guides,
    ];
  });
  return [
    ...shelfRails,
    {
      xMin: 565,
      xMax: 670,
      yMin: 292 - heavyHalf,
      yMax: 292 + heavyHalf,
    },
    {
      xMin: 700 - defaultHalf,
      xMax: 840 + defaultHalf,
      yMin: 445.5 - defaultHalf,
      yMax: 498 + basketCornerMiter,
    },
  ];
}

/** Returns moving carrier, slip, unit, and actor obstacles at one pose. */
export function getShelfDynamicObstacles(
  input: Readonly<Input>,
  pose: Readonly<ShelfFramePose>,
  metrics: Readonly<ShelfThemeMetrics>,
): StockObstacleBox[] {
  const { defaultHalf, emphasisHalf } = metrics;
  const wheelRadius = input.deliveryMode === "cargo-bike" ? 20 : 10;
  const carrierBox: StockObstacleBox = {
    xMin: 665 + pose.carrierX - emphasisHalf,
    xMax: 800 + pose.carrierX + wheelRadius + emphasisHalf,
    yMin: 330 - emphasisHalf,
    yMax: 424 + wheelRadius + emphasisHalf,
  };
  const slipBoxes: StockObstacleBox[] = input.showOrderSlip
    ? [
        {
          xMin: pose.orderSlipX - SHELF_UNIT_HALF_STROKE,
          xMax: pose.orderSlipX + 72 + SHELF_UNIT_HALF_STROKE,
          yMin: pose.orderSlipY - SHELF_UNIT_HALF_STROKE,
          yMax: pose.orderSlipY + 24 + SHELF_UNIT_HALF_STROKE,
        },
      ]
    : [];
  const unitBoxes: StockObstacleBox[] = pose.units.map((unit) => {
    return {
      xMin: unit.x - 12 - defaultHalf,
      xMax: unit.x + 12 + defaultHalf,
      yMin: unit.y - 14 - defaultHalf,
      yMax: unit.y + 14 + defaultHalf,
    };
  });
  return [
    carrierBox,
    ...slipBoxes,
    ...unitBoxes,
    ..._getActorObstacles(pose.retailer, true, metrics),
    ..._getActorObstacles(pose.shopper, false, metrics),
  ];
}
