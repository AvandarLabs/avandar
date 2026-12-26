import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getQuarantineScheduleFromMotion } from "./getQuarantineScheduleFromMotion";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./InvalidTableQuarantine.schema";

/** What one frame shows of the table, its shutter and the two outcomes. */
export type QuarantineState = {
  /** The table's own rows. The attempted value is never one of them. */
  rows: Input["originalRows"];
  isAttemptShown: boolean;
  /** How far the attempt has come, from 0 to stopped at the cover at 1. */
  attemptReach: number;
  /** How far the replacement has slid in, only while it is staged. */
  staging: number | undefined;
  /** Whether the replacement has taken the place of every row. */
  isCommitted: boolean;
  /** How much of the rows the shutter covers, from 0 to all of them at 1. */
  cover: number;
  /** How far the shutter has gone back up, from 0 to clear of them at 1. */
  opening: number;
  isReadable: boolean;
};

/**
 * Blocks reads before the shutter moves, changes rows only behind it, and
 * allows reads again on the frame a committed replacement is fully uncovered.
 */
export function getQuarantineStateFromFrame({
  frame,
  input,
  motion,
}: Readonly<{
  frame: number;
  input: Input;
  motion: VideoMotion;
}>): QuarantineState {
  const schedule = getQuarantineScheduleFromMotion(motion);
  const { closing, attempt, staging, opening } = schedule;
  const easing = getLandingEasingFromCurve(motion.travel.easing);
  const { performed } = input.reload;
  const isAttemptShown = input.showAttempt && frame >= attempt.from;
  const isCommitted = performed && frame >= schedule.commitAt;
  const isStaged = performed && frame >= staging.from && !isCommitted;
  const closed = getForwardProgress({ frame, ...closing, easing });
  const opened = performed
    ? getForwardProgress({ frame, ...opening, easing })
    : 0;
  return {
    // A whole replacement takes the place of every row at once.
    rows: isCommitted ? input.reload.rows : input.originalRows,
    isAttemptShown,
    attemptReach: isAttemptShown
      ? getForwardProgress({ frame, ...attempt, easing })
      : 0,
    staging: isStaged
      ? getForwardProgress({ frame, ...staging, easing })
      : undefined,
    isCommitted,
    cover: closed * (1 - opened),
    opening: opened,
    isReadable: frame < closing.from || opened === 1,
  };
}
