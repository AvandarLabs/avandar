import {
  type MotionOptions,
  MotionSettings,
} from "../../motion-components/MotionSettings/MotionSettings";
/** A beat's authored length and incoming overlap. */
export type TimedBeat = {
  duration: number;
  transition: {
    frames: number;
    motion?: MotionOptions;
  };
};
/** A stock frame a diagram holds, and the beat frame that releases it. */
export type StockClock = {
  holdFrame: number;
  releaseAt: number;
};
/** The clock of a diagram without its own: it plays as its beat starts. */
const SHARED_STOCK_CLOCK: StockClock = { holdFrame: 12, releaseAt: 0 };
/** Stock frames a diagram plays on each beat frame. */
const STOCK_RATE = 0.85;
/**
 * Resolve beat positions while retaining a readable interval between overlaps.
 */
function _getContinuityTimeline(beats: readonly TimedBeat[]): Array<{
  start: number;
  end: number;
}> {
  let end = 0;
  return beats.map((beat, index) => {
    const overlap =
      index === 0
        ? 0
        : MotionSettings.getMotionDuration({
            frames: beat.transition.frames,
            options: beat.transition.motion,
          });
    const outgoing = MotionSettings.getMotionDuration({
      frames: beats[index + 1]?.transition.frames ?? 0,
      options: beats[index + 1]?.transition.motion,
    });
    if (overlap + outgoing >= beat.duration) {
      throw new Error("Transition overlap must leave a readable beat interval");
    }
    const start = end - overlap;
    end = start + beat.duration;
    return { start, end };
  });
}
/**
 * Sample one stock reveal, then hold its resolved pose before the loop reset.
 * With a clock, the reveal first holds the clock's frame until its release.
 */
function _sampleStockFrame({
  frame,
  settleFrame = 150,
  clock = SHARED_STOCK_CLOCK,
}: Readonly<{
  frame: number;
  settleFrame?: number;
  clock?: Readonly<StockClock>;
}>): number {
  const { holdFrame, releaseAt } = clock;
  return Math.min(
    settleFrame,
    holdFrame + Math.max(0, frame - releaseAt) * STOCK_RATE,
  );
}
/** The beat frame on which a released diagram reaches its settled pose. */
function _getStockSettleFrame({
  settleFrame,
  clock: { holdFrame, releaseAt },
}: Readonly<{ settleFrame: number; clock: Readonly<StockClock> }>): number {
  return releaseAt + Math.ceil((settleFrame - holdFrame) / STOCK_RATE);
}
/** Keep a product segment mounted and hold its final authored fixture state. */
function _getProductFrame({
  frame,
  segment,
}: Readonly<{
  frame: number;
  segment: {
    fromFrame: number;
    toFrame: number;
    leadIn: number;
  };
}>): number {
  return Math.min(
    segment.toFrame,
    segment.fromFrame + Math.max(0, frame - segment.leadIn),
  );
}

/** Samples beat schedules and held media frames for continuity films. */
export const ContinuityTimeline = {
  /**
   * Resolve beat positions while retaining a readable interval between
   * overlaps.
   */
  getContinuityTimeline: _getContinuityTimeline,
  /**
   * Sample one stock reveal, then hold its resolved pose before the loop reset.
   * With a clock, the reveal first holds the clock's frame until its release.
   */
  sampleStockFrame: _sampleStockFrame,
  /** The beat frame on which a released diagram reaches its settled pose. */
  getStockSettleFrame: _getStockSettleFrame,
  /**
   * Keep a product segment mounted and hold its final authored fixture state.
   */
  getProductFrame: _getProductFrame,
};
