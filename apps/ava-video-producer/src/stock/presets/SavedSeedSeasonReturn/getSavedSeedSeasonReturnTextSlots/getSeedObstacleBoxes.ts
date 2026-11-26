import { getSeedBalancesFromInput } from "../getSeedBalancesFromInput";
import {
  SEED_UNIT_HALF_STROKE,
  type SeedThemeMetrics,
} from "../SavedSeedSeasonReturnTextGeometry";
import { getCropSymbolObstacleBoxes } from "./getCropSymbolObstacleBoxes";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../SavedSeedSeasonReturn.schema";
import type { SeedFramePose } from "./getSeedTimelineFromTheme";

type Point = Readonly<{ x: number; y: number }>;

type SeedObstacleOptions = {
  input: Readonly<Input>;
  timeline: readonly SeedFramePose[];
  metrics: Readonly<SeedThemeMetrics>;
};

function _getLineSegmentBox(
  start: Point,
  end: Point,
  strokeHalf: number,
): StockObstacleBox {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) {
    return {
      xMin: start.x - strokeHalf,
      xMax: start.x + strokeHalf,
      yMin: start.y - strokeHalf,
      yMax: start.y + strokeHalf,
    };
  }
  const padX = (Math.abs(dy) / length) * strokeHalf;
  const padY = (Math.abs(dx) / length) * strokeHalf;
  return {
    xMin: Math.min(start.x, end.x) - padX,
    xMax: Math.max(start.x, end.x) + padX,
    yMin: Math.min(start.y, end.y) - padY,
    yMax: Math.max(start.y, end.y) + padY,
  };
}

function _getPersonBox(
  x: number,
  y: number,
  personHalf: number,
): StockObstacleBox {
  return {
    xMin: x - 10 - personHalf,
    xMax: x + 10 + personHalf,
    yMin: y - 21 - personHalf,
    yMax: y + 25 + personHalf,
  };
}

function _getStaticContainerBoxes(
  input: Readonly<Input>,
  metrics: Readonly<SeedThemeMetrics>,
): StockObstacleBox[] {
  const { emphasisHalf, personHalf } = metrics;
  return [
    { xMin: 48, xMax: 238, yMin: 400 - emphasisHalf, yMax: 405 + emphasisHalf },
    {
      xMin: 278 - emphasisHalf,
      xMax: 478 + emphasisHalf,
      yMin: 290,
      yMax: 410 + emphasisHalf,
    },
    {
      xMin: 508 - emphasisHalf,
      xMax: 708 + emphasisHalf,
      yMin: 390,
      yMax: 410 + emphasisHalf,
    },
    {
      xMin: 728 - SEED_UNIT_HALF_STROKE,
      xMax: 928 + SEED_UNIT_HALF_STROKE,
      yMin: 320 - SEED_UNIT_HALF_STROKE,
      yMax: 410 + SEED_UNIT_HALF_STROKE,
    },
    ...(input.cultivator.mode === "cooperative"
      ? [_getPersonBox(65, 295, personHalf)]
      : []),
  ];
}

function _getPortionBoxes(
  pose: Readonly<SeedFramePose>,
  balances: ReturnType<typeof getSeedBalancesFromInput>,
): StockObstacleBox[] {
  const { current, remaining, sown, loss, scale } = balances;
  if (pose.frame < 12) {
    return [{ xMin: 58, xMax: 238, yMin: 385, yMax: 397 }];
  }
  const lossPoint =
    pose.frame < 74
      ? {
          x: pose.reservePosition.x + (remaining + sown) * scale,
          y: pose.reservePosition.y,
        }
      : pose.lossPosition;
  const sownPoint =
    pose.frame < 124
      ? {
          x: pose.reservePosition.x + remaining * scale,
          y: pose.reservePosition.y,
        }
      : pose.sownPosition;
  return [
    { x: 58, y: 385, width: current * scale },
    {
      x: pose.reservePosition.x,
      y: pose.reservePosition.y,
      width: remaining * scale,
    },
    { x: sownPoint.x, y: sownPoint.y, width: sown * scale },
    { x: lossPoint.x, y: lossPoint.y, width: loss * scale },
  ]
    .filter((band) => {
      return band.width > 0;
    })
    .map((band) => {
      return {
        xMin: band.x,
        xMax: band.x + band.width,
        yMin: band.y,
        yMax: band.y + 12,
      };
    });
}

function _getDynamicPoseBoxes(
  pose: Readonly<SeedFramePose>,
  balances: ReturnType<typeof getSeedBalancesFromInput>,
  metrics: Readonly<SeedThemeMetrics>,
): StockObstacleBox[] {
  const lidY = 286 - pose.lidOpen * 36;
  const person = _getPersonBox(
    pose.hand.x - 28,
    pose.hand.y - 40,
    metrics.personHalf,
  );
  return [
    { xMin: 278, xMax: 478, yMin: lidY, yMax: lidY + 5 },
    person,
    ...(pose.hand.action
      ? [
          _getLineSegmentBox(
            { x: pose.hand.x - 28, y: pose.hand.y - 40 },
            { x: pose.hand.x, y: pose.hand.y },
            metrics.emphasisHalf,
          ),
        ]
      : []),
    ...(balances.sown > 0
      ? [
          _getLineSegmentBox(
            { x: 738, y: 399 },
            { x: pose.furrowX2, y: 399 },
            metrics.defaultHalf,
          ),
        ]
      : []),
    ..._getPortionBoxes(pose, balances),
  ];
}

/**
 * Returns every static and frame-sampled obstacle box for
 * `saved-seed-season-return`, including crop symbol, containers, jar lid,
 * material bands, furrow, and cultivator glyphs.
 */
export function getSeedObstacleBoxes({
  input,
  timeline,
  metrics,
}: Readonly<SeedObstacleOptions>): StockObstacleBox[] {
  const balances = getSeedBalancesFromInput(input);
  return [
    ...getCropSymbolObstacleBoxes(input.crop.symbol, metrics.defaultHalf),
    ..._getStaticContainerBoxes(input, metrics),
    ...timeline.flatMap((pose) => {
      return _getDynamicPoseBoxes(pose, balances, metrics);
    }),
  ];
}
