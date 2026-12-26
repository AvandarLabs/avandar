import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** A step's last resting frame before it and the frame it is finished on. */
export type QuarantineSpan = { from: number; to: number };

/** Every step of the quarantine. Each one starts after the last has ended. */
export type QuarantineSchedule = {
  /** Reads are blocked on its first frame, and the shutter comes down. */
  closing: QuarantineSpan;
  /** The attempted row shows on its first frame, and is stopped on its last. */
  attempt: QuarantineSpan;
  /** The replacement slides in behind the shutter. */
  staging: QuarantineSpan;
  /** Every row is replaced at once. */
  commitAt: number;
  /** The shutter goes back up. Reads are allowed again on its last frame. */
  opening: QuarantineSpan;
};

/** Each step's first frame and its length at the standard tempo. */
const STEPS = {
  closing: { from: 15, length: 13 },
  attempt: { from: 29, length: 18 },
  staging: { from: 78, length: 33 },
  opening: { from: 122, length: 23 },
} as const;
const COMMIT_FROM = 112;
/** The frame the shutter is gone by, however slow the tempo. */
const LATEST_REST = 145;
const LOOP_FRAMES = 180;
/** Reading time kept between the last change and the loop fade. */
const HOLD_FRAMES = 12;

/**
 * Frames of every step under one theme's motion. Each step starts on its own
 * cue, and a slow tempo lets it run on only until the next one starts, so the
 * rows never change before the shutter is down. A long loop fade draws all of
 * them together to keep the reading hold. Read by
 * `getQuarantineStateFromFrame`.
 */
export function getQuarantineScheduleFromMotion(
  motion: Pick<VideoMotion, "scale" | "loopFade">,
): QuarantineSchedule {
  const start = STEPS.closing.from;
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
    /** The frame this step has to end by, however long it would take. */
    nextFrom: number;
  }>): QuarantineSpan => {
    const length = Math.min(nextFrom - step.from, motion.scale(step.length));
    return { from: getCue(step.from), to: getCue(step.from + length) };
  };
  return {
    closing: getSpan({ step: STEPS.closing, nextFrom: STEPS.attempt.from }),
    attempt: getSpan({ step: STEPS.attempt, nextFrom: STEPS.staging.from }),
    staging: getSpan({ step: STEPS.staging, nextFrom: COMMIT_FROM }),
    commitAt: getCue(COMMIT_FROM),
    opening: getSpan({ step: STEPS.opening, nextFrom: LATEST_REST }),
  };
}
