import { getSeedBalancesFromInput } from "../getSeedBalancesFromInput";
import {
  SEED_UNIT_HALF_STROKE,
  type SeedMotionKind,
  type SeedThemeMetrics,
} from "../SavedSeedSeasonReturnTextGeometry";
import { getCropSymbolObstacleBoxes } from "./getCropSymbolObstacleBoxes";
import { createSeedSegmentObstacle } from "./getSeedPolylinePolygons";
import type { Input } from "../SavedSeedSeasonReturn.schema";
import type { SeedObstacle } from "./clearSeedObstacleBands";
import type { SeedFramePose } from "./getSeedTimelineFromTheme";

type SeedObstacleOptions = {
  input: Readonly<Input>;
  timeline: readonly SeedFramePose[];
  metrics: Readonly<SeedThemeMetrics>;
};

type PortionBand = Readonly<{
  x: number;
  y: number;
  width: number;
  motions: readonly SeedMotionKind[];
}>;

function _createBoxObstacle(
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  kind: "box" | "shape" | "static",
  motions: readonly SeedMotionKind[],
): SeedObstacle {
  return { shape: "box", box: { xMin, xMax, yMin, yMax }, kind, motions };
}

function _createPersonObstacle(
  x: number,
  y: number,
  personHalf: number,
  motions: readonly SeedMotionKind[],
): SeedObstacle {
  return _createBoxObstacle(
    x - 10 - personHalf,
    x + 10 + personHalf,
    y - 21 - personHalf,
    y + 25 + personHalf,
    "static",
    motions,
  );
}

function _getStaticContainerObstacles(
  input: Readonly<Input>,
  metrics: Readonly<SeedThemeMetrics>,
): SeedObstacle[] {
  const { emphasisHalf, personHalf } = metrics;
  const unit = SEED_UNIT_HALF_STROKE;
  return [
    _createBoxObstacle(
      48,
      238,
      400 - emphasisHalf,
      405 + emphasisHalf,
      "shape",
      [],
    ),
    _createBoxObstacle(
      278 - emphasisHalf,
      478 + emphasisHalf,
      290,
      410 + emphasisHalf,
      "shape",
      [],
    ),
    _createBoxObstacle(
      508 - emphasisHalf,
      708 + emphasisHalf,
      390,
      410 + emphasisHalf,
      "shape",
      [],
    ),
    _createBoxObstacle(
      728 - unit,
      928 + unit,
      320 - unit,
      410 + unit,
      "box",
      [],
    ),
    ...(input.cultivator.mode === "cooperative"
      ? [_createPersonObstacle(65, 295, personHalf, [])]
      : []),
  ];
}

function _getPortionBands(
  pose: Readonly<SeedFramePose>,
  balances: ReturnType<typeof getSeedBalancesFromInput>,
): PortionBand[] {
  const { current, remaining, sown, loss, scale } = balances;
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
    { x: 58, y: 385, width: current * scale, motions: [] },
    {
      x: pose.reservePosition.x,
      y: pose.reservePosition.y,
      width: remaining * scale,
      motions: ["travel"],
    },
    {
      x: sownPoint.x,
      y: sownPoint.y,
      width: sown * scale,
      motions: ["travel"],
    },
    {
      x: lossPoint.x,
      y: lossPoint.y,
      width: loss * scale,
      motions: ["travel"],
    },
  ];
}

function _getPortionObstacles(
  pose: Readonly<SeedFramePose>,
  balances: ReturnType<typeof getSeedBalancesFromInput>,
): SeedObstacle[] {
  if (pose.frame < 12) {
    return [_createBoxObstacle(58, 238, 385, 397, "static", [])];
  }
  return _getPortionBands(pose, balances)
    .filter((band) => {
      return band.width > 0;
    })
    .map((band) => {
      return _createBoxObstacle(
        band.x,
        band.x + band.width,
        band.y,
        band.y + 12,
        "static",
        band.motions,
      );
    });
}

function _getDynamicPoseObstacles(
  pose: Readonly<SeedFramePose>,
  balances: ReturnType<typeof getSeedBalancesFromInput>,
  metrics: Readonly<SeedThemeMetrics>,
): SeedObstacle[] {
  const lidY = 286 - pose.lidOpen * 36;
  const person = _createPersonObstacle(
    pose.hand.x - 28,
    pose.hand.y - 40,
    metrics.personHalf,
    pose.hand.motions,
  );
  return [
    _createBoxObstacle(
      278,
      478,
      lidY,
      lidY + 5,
      "static",
      pose.isLidMoving ? ["travel"] : [],
    ),
    person,
    ...(pose.hand.action
      ? createSeedSegmentObstacle({
          start: { x: pose.hand.x - 28, y: pose.hand.y - 40 },
          end: { x: pose.hand.x, y: pose.hand.y },
          halfStroke: metrics.emphasisHalf,
          kind: "shape",
          motions: pose.hand.motions,
        })
      : []),
    ...(balances.sown > 0
      ? createSeedSegmentObstacle({
          start: { x: 738, y: 399 },
          end: { x: pose.furrowX2, y: 399 },
          halfStroke: metrics.defaultHalf,
          kind: "shape",
          motions: pose.furrowProgress !== 0 ? ["entrance"] : [],
        })
      : []),
    ..._getPortionObstacles(pose, balances),
  ];
}

/**
 * Returns every static and frame-sampled obstacle for
 * `saved-seed-season-return`, including crop symbol, containers, jar lid,
 * material bands, furrow, and cultivator glyphs.
 */
export function getSeedObstacleBoxes({
  input,
  timeline,
  metrics,
}: Readonly<SeedObstacleOptions>): SeedObstacle[] {
  const balances = getSeedBalancesFromInput(input);
  return [
    ...getCropSymbolObstacleBoxes(input.crop.symbol, metrics.defaultHalf),
    ..._getStaticContainerObstacles(input, metrics),
    ...timeline.flatMap((pose) => {
      return _getDynamicPoseObstacles(pose, balances, metrics);
    }),
  ];
}
