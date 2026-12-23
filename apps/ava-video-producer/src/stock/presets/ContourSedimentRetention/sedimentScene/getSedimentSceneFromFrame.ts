import { getForwardProgress } from "../../../primitives/getForwardProgress/getForwardProgress";
import { getHillYFromX } from "./getHillYFromX";
import {
  getLoadFromProgress,
  SETTLED_BORDER,
  type LoadPose,
} from "./getLoadFromProgress";
import { getSmoothStep } from "./getSmoothStep";
import { getTreatmentPoseFromProgress } from "./getTreatmentPoseFromProgress";
import { HILL, LOAD, STEWARD } from "./sedimentScene.constants";
import type { Input } from "../ContourSedimentRetention.schema";
import type { LinePaint } from "./getSedimentLaneFromPaint";
import type { SedimentSchedule } from "./getSedimentScheduleFromMotion";

type Point = { x: number; y: number };

/** The steward at one frame. */
export type StewardPose = {
  /** The middle of both feet, on the hill. */
  foot: Point;
  hand: Point;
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
/** Places of the load's downhill end between which the steward steps back. */
const STEP_BACK = { from: LOAD.left + LOAD.width, to: 365 } as const;

function _getPointBetween({
  start,
  end,
  share,
}: Readonly<{ start: Point; end: Point; share: number }>): Point {
  return {
    x: start.x + (end.x - start.x) * share,
    y: start.y + (end.y - start.y) * share,
  };
}

/**
 * The steward with a hand on the treatment, who then steps back on the hill's
 * surface to watch what it holds. The load's own place moves them, so they
 * are out of its way before it reaches them however fast it comes.
 */
function _getStewardPose({
  treatment,
  front,
  hillPaint,
}: Readonly<{
  treatment: Point;
  /** The downhill end of the load. */
  front: number;
  /** How far the hill's outline inks above its edge. */
  hillPaint: number;
}>): StewardPose {
  const { reach, watch } = STEWARD;
  const share = getSmoothStep({ value: front, ...STEP_BACK });
  const workX = treatment.x - reach;
  const work = { x: workX, y: getHillYFromX(workX) - hillPaint };
  const lookout = {
    x: watch.x,
    y: getHillYFromX(watch.x) - hillPaint - watch.back,
  };
  const grip = { x: treatment.x, y: treatment.y + GRIP };
  const pointing = { x: lookout.x + POINTING.x, y: lookout.y + POINTING.y };
  return {
    foot: _getPointBetween({ start: work, end: lookout, share }),
    hand: _getPointBetween({ start: grip, end: pointing, share }),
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
  // The export is out once no ink of it is on the exit's line.
  const exitedAt = HILL.toe.x + paint.exit + paint.sediment;
  const hasRearCleared = border >= exitedAt;
  const hasSettled = border >= SETTLED_BORDER;
  return {
    treatment,
    isTreatmentSeated: frame >= carry.to,
    steward: _getStewardPose({
      treatment,
      front: border + LOAD.width * exportedShare,
      hillPaint: paint.hill,
    }),
    load,
    isFrontAtExit: (exported?.right ?? 0) >= HILL.toe.x,
    isRetainedShown: retainedShare > 0 ? hasSettled : hasRearCleared,
    isExportedShown: exportedShare > 0 ? hasRearCleared : hasSettled,
    isBalanceShown: frame >= balanceAt,
  };
}
