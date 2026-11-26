import {
  SHELF_UNIT_HALF_STROKE,
  type ShelfActorPose,
  type ShelfFramePose,
  type ShelfMotionKind,
  type ShelfObstacle,
  type ShelfPoint,
  type ShelfThemeMetrics,
} from "../RetailShelfReplenishmentTextGeometry";
import { getShelfPolylinePolygons } from "./getShelfPolylinePolygons";
import type { Input } from "../RetailShelfReplenishment.schema";

const BASKET_HANDLE_STEPS = Array.from({ length: 7 }, (_unused, index) => {
  return index / 6;
});

function _getBasketHandlePoints(): ShelfPoint[] {
  return BASKET_HANDLE_STEPS.map((ratio) => {
    const inverse = 1 - ratio;
    return {
      x:
        inverse * inverse * 715 +
        2 * inverse * ratio * 770 +
        ratio * ratio * 825,
      y:
        inverse * inverse * 463 +
        2 * inverse * ratio * 428 +
        ratio * ratio * 463,
    };
  });
}

function _getActorObstacles(
  actor: Readonly<ShelfActorPose>,
  isWorker: boolean,
  metrics: Readonly<ShelfThemeMetrics>,
): ShelfObstacle[] {
  const { personHalf, emphasisHalf } = metrics;
  const scale = 40 / 48;
  const motions: readonly ShelfMotionKind[] = actor.isMoving ? ["travel"] : [];
  const elbow = { x: (actor.x + actor.handX) / 2, y: actor.handY + 16 };
  const arm = getShelfPolylinePolygons({
    points: [
      { x: actor.x, y: actor.y },
      elbow,
      { x: actor.handX, y: actor.handY },
    ],
    halfStroke: emphasisHalf,
    kind: "shape",
    motions,
    roundCaps: true,
  });
  return [
    {
      shape: "box",
      box: {
        xMin: actor.x - 10 * scale - personHalf,
        xMax: actor.x + (isWorker ? 19 : 10) * scale + personHalf,
        yMin: actor.y - 21 * scale - personHalf,
        yMax: actor.y + 25 * scale + personHalf,
      },
      kind: "static",
      motions,
    },
    ...arm,
    {
      shape: "circle",
      cx: actor.handX,
      cy: actor.handY,
      radius: 3.5,
      kind: "static",
      motions,
    },
  ];
}

function _getBayGuideObstacles(count: number, index: number): ShelfObstacle[] {
  return Array.from({ length: count }, (_unused, slotIndex) => {
    return {
      shape: "box",
      box: {
        xMin: 166 + slotIndex * 56 - SHELF_UNIT_HALF_STROKE,
        xMax: 194 + slotIndex * 56 + SHELF_UNIT_HALF_STROKE,
        yMin: 183 + index * 105 - SHELF_UNIT_HALF_STROKE,
        yMax: 217 + index * 105 + SHELF_UNIT_HALF_STROKE,
      },
      kind: "box",
      motions: [],
    };
  });
}

function _getBayStaticObstacles(
  good: Readonly<Input["goods"][number]>,
  index: number,
  emphasisHalf: number,
): ShelfObstacle[] {
  const baseY = 221 + index * 105;
  return [
    {
      shape: "box",
      box: {
        xMin: 155 - emphasisHalf,
        xMax: 480,
        yMin: baseY - emphasisHalf,
        yMax: baseY + emphasisHalf,
      },
      kind: "shape",
      motions: [],
    },
    {
      shape: "box",
      box: {
        xMin: 155 - emphasisHalf,
        xMax: 155 + emphasisHalf,
        yMin: 187 + index * 105,
        yMax: baseY + emphasisHalf,
      },
      kind: "shape",
      motions: [],
    },
    ..._getBayGuideObstacles(good.openingUnits + good.incomingUnits, index),
  ];
}

function _getCarrierFrameObstacles(
  shift: number,
  emphasisHalf: number,
  motions: readonly ShelfMotionKind[],
): ShelfObstacle[] {
  return [
    ...getShelfPolylinePolygons({
      points: [
        { x: 680 + shift, y: 354 },
        { x: 680 + shift, y: 424 },
        { x: 814 + shift, y: 424 },
        { x: 814 + shift, y: 344 },
      ],
      halfStroke: emphasisHalf,
      kind: "shape",
      motions,
    }),
    ...getShelfPolylinePolygons({
      points: [
        { x: 680 + shift, y: 424 },
        { x: 665 + shift, y: 330 },
      ],
      halfStroke: emphasisHalf,
      kind: "shape",
      motions,
    }),
  ];
}

function _getCarrierObstacles(
  input: Readonly<Input>,
  pose: Readonly<ShelfFramePose>,
  metrics: Readonly<ShelfThemeMetrics>,
): ShelfObstacle[] {
  const { defaultHalf, emphasisHalf } = metrics;
  const wheelRadius = input.deliveryMode === "cargo-bike" ? 20 : 10;
  const motions: readonly ShelfMotionKind[] = pose.carrierMoved
    ? ["travel"]
    : [];
  const shift = pose.carrierX;
  const wheels: ShelfObstacle[] = [700, 800].map((cx) => {
    return {
      shape: "circle",
      cx: cx + shift,
      cy: 424,
      radius: wheelRadius + emphasisHalf,
      kind: "shape",
      motions,
    };
  });
  const bike =
    input.deliveryMode === "cargo-bike"
      ? getShelfPolylinePolygons({
          points: [
            { x: 700 + shift, y: 424 },
            { x: 730 + shift, y: 344 },
            { x: 765 + shift, y: 424 },
            { x: 700 + shift, y: 424 },
            { x: 750 + shift, y: 370 },
            { x: 790 + shift, y: 370 },
          ],
          halfStroke: defaultHalf,
          kind: "shape",
          motions,
        })
      : [];
  return [
    ..._getCarrierFrameObstacles(shift, emphasisHalf, motions),
    ...wheels,
    ...bike,
  ];
}

/** Returns stroked shelf rail, slot guide, counter, and basket obstacles. */
export function getShelfStaticObstacles(
  input: Readonly<Input>,
  metrics: Readonly<ShelfThemeMetrics>,
): ShelfObstacle[] {
  const { defaultHalf, emphasisHalf, heavyHalf } = metrics;
  const shelfBays = input.goods.flatMap((good, index) => {
    return _getBayStaticObstacles(good, index, emphasisHalf);
  });
  const basketBody = getShelfPolylinePolygons({
    points: [
      { x: 700, y: 463 },
      { x: 710, y: 498 },
      { x: 830, y: 498 },
      { x: 840, y: 463 },
    ],
    halfStroke: defaultHalf,
    kind: "shape",
    motions: [],
  });
  const basketHandle = getShelfPolylinePolygons({
    points: _getBasketHandlePoints(),
    halfStroke: defaultHalf,
    kind: "shape",
    motions: [],
  });
  return [
    ...shelfBays,
    {
      shape: "box",
      box: {
        xMin: 565,
        xMax: 670,
        yMin: 292 - heavyHalf,
        yMax: 292 + heavyHalf,
      },
      kind: "shape",
      motions: [],
    },
    ...basketBody,
    ...basketHandle,
  ];
}

/** Returns moving carrier, slip, unit, and actor obstacles at one pose. */
export function getShelfDynamicObstacles(
  input: Readonly<Input>,
  pose: Readonly<ShelfFramePose>,
  metrics: Readonly<ShelfThemeMetrics>,
): ShelfObstacle[] {
  const slipBoxes: ShelfObstacle[] = input.showOrderSlip
    ? [
        {
          shape: "box",
          box: {
            xMin: pose.orderSlipX - SHELF_UNIT_HALF_STROKE,
            xMax: pose.orderSlipX + 72 + SHELF_UNIT_HALF_STROKE,
            yMin: pose.orderSlipY - SHELF_UNIT_HALF_STROKE,
            yMax: pose.orderSlipY + 24 + SHELF_UNIT_HALF_STROKE,
          },
          kind: "box",
          motions: pose.slipMoved ? ["travel"] : [],
        },
      ]
    : [];
  const unitBoxes: ShelfObstacle[] = pose.units.map((unit) => {
    return {
      shape: "box",
      box: {
        xMin: unit.x - 12 - metrics.defaultHalf,
        xMax: unit.x + 12 + metrics.defaultHalf,
        yMin: unit.y - 14 - metrics.defaultHalf,
        yMax: unit.y + 14 + metrics.defaultHalf,
      },
      kind: "box",
      motions: unit.isMoving ? ["travel"] : [],
    };
  });
  return [
    ..._getCarrierObstacles(input, pose, metrics),
    ...slipBoxes,
    ...unitBoxes,
    ..._getActorObstacles(pose.retailer, true, metrics),
    ..._getActorObstacles(pose.shopper, false, metrics),
  ];
}
