import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** A step's last resting frame before it and the frame it is finished on. */
export type TransferSpan = { from: number; to: number };

/** Every step of the transfer. Each one starts after the last has ended. */
export type TransferSchedule = {
  pack: TransferSpan;
  close: TransferSpan;
  travel: TransferSpan;
  open: TransferSpan;
  unload: TransferSpan;
  /** The hand goes back to the folio's handle. */
  release: TransferSpan;
};

/** Each step's first frame and its length at the standard tempo. */
const STEPS: Readonly<
  Record<keyof TransferSchedule, { from: number; length: number }>
> = {
  pack: { from: 32, length: 43 },
  close: { from: 76, length: 8 },
  travel: { from: 85, length: 23 },
  open: { from: 114, length: 9 },
  unload: { from: 124, length: 20 },
  release: { from: 145, length: 2 },
};
/** The frame the folio stands in Tool B by, however slow the tempo. */
const LATEST_ARRIVAL = 113;
/** The frame every step has ended by, however slow the tempo. */
const LATEST_REST = 147;
const LOOP_FRAMES = 180;
/** Reading time kept between the last move and the loop fade. */
const HOLD_FRAMES = 12;

/**
 * Frames of every step under one theme's motion. Each step starts on its own
 * cue, and a slow tempo lets it run on only until the next one starts, so the
 * order of the steps never changes. A long loop fade draws all of them
 * together to keep the reading hold. Read by `getTransferSceneFromFrame` and
 * the captions.
 */
export function getTransferScheduleFromMotion(
  motion: Pick<VideoMotion, "scale" | "loopFade">,
): TransferSchedule {
  const start = STEPS.pack.from;
  const latestRest = LOOP_FRAMES - motion.loopFade.graphic - HOLD_FRAMES;
  const squeeze = Math.min(1, (latestRest - start) / (LATEST_REST - start));
  const getSpan = ({
    step,
    nextFrom,
  }: Readonly<{
    step: (typeof STEPS)[keyof typeof STEPS];
    /** The frame this step has to end by, however long it would take. */
    nextFrom: number;
  }>): TransferSpan => {
    const length = Math.min(nextFrom - step.from, motion.scale(step.length));
    const from = start + (step.from - start) * squeeze;
    return { from, to: from + length * squeeze };
  };
  return {
    pack: getSpan({ step: STEPS.pack, nextFrom: STEPS.close.from }),
    close: getSpan({ step: STEPS.close, nextFrom: STEPS.travel.from }),
    travel: getSpan({ step: STEPS.travel, nextFrom: LATEST_ARRIVAL }),
    open: getSpan({ step: STEPS.open, nextFrom: STEPS.unload.from }),
    unload: getSpan({ step: STEPS.unload, nextFrom: STEPS.release.from }),
    release: getSpan({ step: STEPS.release, nextFrom: LATEST_REST }),
  };
}
