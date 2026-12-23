import { getForwardProgress } from "../../../primitives/getForwardProgress/getForwardProgress";
import { getHillYFromX } from "./getHillYFromX";
import {
  getLoadFromProgress,
  SETTLED_BORDER,
  type LoadPose,
} from "./getLoadFromProgress";
import { getTreatmentPoseFromProgress } from "./getTreatmentPoseFromProgress";
import {
  EXPORT_REST,
  HILL,
  LOAD,
  STEWARD,
  TREATMENT,
} from "./sedimentScene.constants";
import type { Input } from "../ContourSedimentRetention.schema";
import type { LinePaint } from "./getSedimentLaneFromPaint";
import type { SedimentSchedule } from "./getSedimentScheduleFromMotion";

type Point = { x: number; y: number };

/** The steward at one frame. */
export type StewardPose = {
  /** The middle of both feet, on the hill. */
  foot: Point;
  hand: Point;
  opacity: number;
};

/** Everything that changes from frame to frame. */
export type SedimentScene = {
  /** The treatment's top left corner. */
  treatment: Point;
  isTreatmentSeated: boolean;
  steward: StewardPose;
  load: LoadPose;
  /** Whether the export's front has reached the exit. */
  isFrontAtExit: boolean;
  isRetainedShown: boolean;
  isExportedShown: boolean;
  isBalanceShown: boolean;
};

/** The steward's hand holds the treatment this far under its top. */
const GRIP = 12;
/** The watching steward's hand, from the feet, pointing at the deposit. */
const POINTING = { x: 38, y: -28 };
/** The load's distance from the steward at which they start to leave. */
const WARNING_DISTANCE = 110;

function _getClampedShare({
  value,
  from,
  to,
}: Readonly<{ value: number; from: number; to: number }>): number {
  return Math.min(1, Math.max(0, (value - from) / (to - from)));
}

/**
 * The steward with a hand on the treatment. They fade out as the load comes
 * near, however fast it comes, and are gone before it reaches them.
 */
function _getCarryingSteward({
  isSeated,
  treatment,
  front,
  hillPaint,
}: Readonly<{
  isSeated: boolean;
  treatment: Point;
  /** The downhill end of the load. */
  front: number;
  /** How far the hill's outline inks above its edge. */
  hillPaint: number;
}>): StewardPose {
  const footX = treatment.x - STEWARD.reach;
  const left = footX - 2 * STEWARD.stride;
  const nearness = _getClampedShare({
    value: front,
    from: left - WARNING_DISTANCE,
    to: left,
  });
  return {
    foot: { x: footX, y: getHillYFromX(footX) - hillPaint },
    hand: { x: treatment.x, y: treatment.y + GRIP },
    // The load lies close behind them while they carry, but it is at rest.
    opacity: isSeated ? 1 - nearness : 1,
  };
}

/** The steward back on the slope the load has left, facing the deposit. */
function _getWatchingSteward({
  border,
  exitedAt,
  hillPaint,
}: Readonly<{
  border: number;
  exitedAt: number;
  hillPaint: number;
}>): StewardPose {
  const x = STEWARD.watchX;
  const foot = { x, y: getHillYFromX(x) - hillPaint };
  return {
    foot,
    hand: { x: foot.x + POINTING.x, y: foot.y + POINTING.y },
    opacity: _getClampedShare({
      value: border,
      from: exitedAt,
      to: EXPORT_REST.left,
    }),
  };
}

/**
 * The whole picture at one frame. Every component of
 * `ContourSedimentRetention` draws from this value and none keeps a clock of
 * its own: the exit arrow answers the export's front, and each amount answers
 * the part it counts. An amount of zero answers the other part instead.
 */
export function getSedimentSceneFromFrame({
  frame,
  sediment: { mobilizedKg, retainedKg },
  schedule,
  paint,
}: Readonly<{
  frame: number;
  sediment: Input["sediment"];
  schedule: SedimentSchedule;
  paint: LinePaint;
}>): SedimentScene {
  const { carry, run, landing: easing, balanceAt } = schedule;
  const retainedShare = retainedKg / mobilizedKg;
  const exportedShare = (mobilizedKg - retainedKg) / mobilizedKg;
  const treatment = getTreatmentPoseFromProgress({
    progress: getForwardProgress({ frame, ...carry, easing }),
    hillPaint: paint.hill + paint.treatment,
  });
  const load = getLoadFromProgress({
    progress: getForwardProgress({ frame, ...run, easing }),
    retainedShare,
    exportedShare,
  });
  const { border, exported } = load;
  const exitedAt = HILL.toe.x + paint.exit;
  const hasRearCleared = border >= exitedAt;
  const hasSettled = border >= SETTLED_BORDER;
  const isSeated = frame >= carry.to;
  const front = border + LOAD.width * exportedShare;
  const hillPaint = paint.hill;
  return {
    treatment,
    isTreatmentSeated: isSeated,
    steward: hasRearCleared
      ? _getWatchingSteward({ border, exitedAt, hillPaint })
      : _getCarryingSteward({ isSeated, treatment, front, hillPaint }),
    load,
    isFrontAtExit: (exported?.right ?? 0) >= HILL.toe.x,
    isRetainedShown: retainedShare > 0 ? hasSettled : hasRearCleared,
    isExportedShown: exportedShare > 0 ? hasRearCleared : hasSettled,
    isBalanceShown: frame >= balanceAt,
  };
}
