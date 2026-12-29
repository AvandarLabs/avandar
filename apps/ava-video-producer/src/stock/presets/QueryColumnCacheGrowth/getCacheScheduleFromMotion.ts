import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** A step's last resting frame before it and the frame it is finished on. */
export type CacheSpan = { from: number; to: number };

/** Every step of the cache story. Each one starts after the last has ended. */
export type CacheSchedule = {
  /** The first request's route reaches its cached columns. */
  request: CacheSpan;
  /** The first request gets its check. */
  coveredAt: number;
  /** The second request's route reaches the slots of its missing columns. */
  missing: CacheSpan;
  /** The table makes room. */
  growth: CacheSpan;
  /** The values, the second check and the new wording all arrive. */
  commitAt: number;
  /** The outline around what was added fades. */
  settle: CacheSpan;
};

/** Each step's first frame and its length at the standard tempo. */
const STEPS = {
  request: { from: 29, length: 12 },
  missing: { from: 61, length: 18 },
  growth: { from: 97, length: 31 },
  settle: { from: 129, length: 17 },
} as const;
const COVERED_FROM = 42;
/** The frame every step has ended by, however slow the tempo. */
const LATEST_REST = 150;
const LOOP_FRAMES = 180;
/** Reading time kept between the last change and the loop fade. */
const HOLD_FRAMES = 12;

/**
 * Frames of every step under one theme's motion. Each step starts on its own
 * cue, and a slow tempo lets it run on only until the next one starts, so
 * nothing is committed before the table has room for it. A long loop fade
 * draws all of them together to keep the reading hold. Read by
 * `getCacheSceneFromFrame`.
 */
export function getCacheScheduleFromMotion(
  motion: Pick<VideoMotion, "scale" | "loopFade">,
): CacheSchedule {
  const start = STEPS.request.from;
  const latestRest = LOOP_FRAMES - motion.loopFade.graphic - HOLD_FRAMES;
  const squeeze = Math.min(1, (latestRest - start) / (LATEST_REST - start));
  const getCue = (frame: number): number => {
    return start + (frame - start) * squeeze;
  };
  const getSpan = ({
    step,
    nextFrom,
  }: Readonly<{
    step: (typeof STEPS)[keyof typeof STEPS];
    /** When the next step starts, however long this one would take. */
    nextFrom: number;
  }>): CacheSpan => {
    const length = Math.min(nextFrom - step.from, motion.scale(step.length));
    return { from: getCue(step.from), to: getCue(step.from + length) };
  };
  return {
    request: getSpan({ step: STEPS.request, nextFrom: COVERED_FROM }),
    coveredAt: getCue(COVERED_FROM),
    missing: getSpan({ step: STEPS.missing, nextFrom: STEPS.growth.from }),
    growth: getSpan({ step: STEPS.growth, nextFrom: STEPS.settle.from }),
    commitAt: getCue(STEPS.settle.from),
    settle: getSpan({ step: STEPS.settle, nextFrom: LATEST_REST }),
  };
}
