import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** The last frame something rests on, and the frame its move ends on. */
export type FundingSpan = { from: number; to: number };

/** The steps that take one batch from the pool to its envelope. */
export type BatchSchedule = {
  /** The bracket comes up around the batch. Its end is the pickup. */
  lift: FundingSpan;
  /** The batch goes to its envelope. Its end is the arrival. */
  carry: FundingSpan;
  /** The empty bracket folds up. */
  fold: FundingSpan;
  /** The coordinator goes on to the next pickup, or back to the station. */
  leave: FundingSpan;
  /** The envelope closes in front of what arrived. */
  close: FundingSpan;
};

/** When every step of the clip happens. */
export type FundingSchedule = {
  pour: {
    /** The last frame on which the trays are level. */
    from: number;
    /** The share of its planned frames that each step of the pour takes. */
    pace: number;
    /** The planned frames between two credits of one donor, at least. */
    lag: number;
  };
  /** The coordinator goes from the station to the first batch. */
  walk: FundingSpan;
  batches: BatchSchedule[];
};

/** The theme's timing a schedule is made from. */
export type ScheduleMotion = Pick<VideoMotion, "scale" | "scaleStagger">;

const POUR_START = 32;
/** The way of the coordinator from the station to the first batch. */
const WALK = { from: 42, length: 16 };
/**
 * The last frame on which each batch lies still, by the number of batches,
 * and how many frames after the last one the coordinator is back.
 */
const PLANS = {
  few: { rests: [64, 87], home: 27 },
  three: { rests: [64, 85, 106], home: 21 },
};
/** How many frames after its rest each step of a batch ends. */
const ENDS = { lift: 4, carry: 14, fold: 16 };
/** How many frames an envelope takes to close. */
const CLOSE_LENGTH = 6;

/**
 * The share of its planned frames that a theme can give a step. Most steps end
 * on the cue of the next one, so they can only be shorter. Nothing waits for
 * the first way of the coordinator, or for an envelope to close.
 */
const PACES = { least: 1 / 3, most: 1, mostAlone: 4 / 3 };
/**
 * What stands between two credits of one donor under the usual stagger, and
 * at most. With more of it, the last ones would have to pass each other.
 */
const LAGS = { usual: 0.5, most: 1 };

/** The share of its planned frames that a step takes under a theme's tempo. */
function _getPace({
  motion: { scale },
  most,
}: Readonly<{ motion: ScheduleMotion; most: number }>): number {
  return Math.max(PACES.least, Math.min(most, scale(1)));
}

function _getLag({ scale, scaleStagger }: Readonly<ScheduleMotion>): number {
  const stagger = scaleStagger(1) / scale(1);
  // An endless frame divided by another one is not a number.
  return Number.isNaN(stagger) ? 0 : Math.min(LAGS.most, LAGS.usual * stagger);
}

/**
 * The frames of one theme's clip. The pour and every batch start on cues of
 * their own, and each step fits between them whatever tempo or stagger a
 * theme names. So the pool is complete before the first batch leaves it.
 */
export function getFundingScheduleFromMotion({
  motion,
  numBatches,
}: Readonly<{
  motion: ScheduleMotion;
  /** The requests that credits go to. */
  numBatches: number;
}>): FundingSchedule {
  const pace = _getPace({ motion, most: PACES.most });
  const alonePace = _getPace({ motion, most: PACES.mostAlone });
  const { rests, home } = numBatches > 2 ? PLANS.three : PLANS.few;
  return {
    pour: { from: POUR_START, pace, lag: _getLag(motion) },
    walk: { from: WALK.from, to: WALK.from + WALK.length * alonePace },
    batches: rests.slice(0, numBatches).map((rest, index) => {
      const [lifted, arrived, folded, back] = [
        ENDS.lift,
        ENDS.carry,
        ENDS.fold,
        home,
      ].map((length) => {
        return rest + length * pace;
      });
      const isLast = index === numBatches - 1;
      const left = isLast ? back : rests[index + 1] + ENDS.lift * pace;
      return {
        lift: { from: rest, to: lifted },
        carry: { from: lifted, to: arrived },
        fold: { from: arrived, to: folded },
        leave: { from: folded, to: left },
        close: { from: arrived, to: arrived + CLOSE_LENGTH * alonePace },
      };
    }),
  };
}
