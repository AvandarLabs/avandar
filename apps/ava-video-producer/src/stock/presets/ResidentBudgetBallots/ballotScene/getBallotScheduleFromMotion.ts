import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** One move: its last resting frame before it and the frame it is done on. */
export type BallotSpan = { from: number; to: number };

/** The same move made by several papers, one after another. */
export type BallotWave = {
  from: number;
  /** Frames between one paper setting off and the next. */
  step: number;
  /** Frames each paper takes. */
  duration: number;
};

/** Every step of the count. Each one starts after the last has ended. */
export type BallotSchedule = {
  /** Residents mark their papers behind their screens. */
  mark: BallotWave;
  cast: BallotWave;
  /** The frame every paper is out of sight on, with the box still shut. */
  sealedAt: number;
  open: BallotSpan;
  extract: BallotWave;
  /** The empty box and side screen fade. */
  clear: BallotSpan;
  settle: BallotWave;
  /** The frame the last paper is counted on. */
  settledAt: number;
};

/** The motion tokens the count reads. */
type BallotMotion = Pick<
  VideoMotion,
  "scale" | "scaleStagger" | "stagger" | "press" | "chip" | "whip" | "loopFade"
>;

/** Latest first and last frame of each step, whatever the tempo. */
const WINDOWS = {
  mark: { from: 18, to: 36 },
  cast: { from: 36, to: 71 },
  open: { from: 77, to: 83 },
  extract: { from: 84, to: 113 },
  clear: { from: 113, to: 119 },
  settle: { from: 108, to: 145 },
} as const;
const LOOP_FRAMES = 180;
/** Reading time kept between the last paper and the loop fade. */
const HOLD_FRAMES = 12;

/** A wave that ends inside its window, however slow or spread out it is. */
function _getWave({
  window: { from, to },
  numPapers,
  step,
  duration,
}: Readonly<{
  window: BallotSpan;
  numPapers: number;
  step: number;
  duration: number;
}>): BallotWave {
  const room = to - from;
  const boundDuration = Math.min(duration, room);
  return {
    from,
    duration: boundDuration,
    step: Math.min(step, (room - boundDuration) / Math.max(1, numPapers - 1)),
  };
}

/** The frames one paper of a wave moves between. */
export function getSpanFromWave({
  wave: { from, step, duration },
  index,
}: Readonly<{ wave: BallotWave; index: number }>): BallotSpan {
  const start = from + index * step;
  return { from: start, to: start + duration };
}

/** The frame the last paper of a wave is done on. */
function _getWaveEnd({
  wave,
  numPapers,
}: Readonly<{ wave: BallotWave; numPapers: number }>): number {
  return getSpanFromWave({ wave, index: numPapers - 1 }).to;
}

/** Marking comes first and is the same however long the loop fade is. */
function _getMarkWave({
  motion,
  numPapers,
}: Readonly<{ motion: BallotMotion; numPapers: number }>): BallotWave {
  return _getWave({
    window: WINDOWS.mark,
    numPapers,
    step: motion.stagger.list,
    duration: motion.press.duration,
  });
}

type Windows = Readonly<
  Record<Exclude<keyof typeof WINDOWS, "mark">, BallotSpan>
>;

/** The windows, drawn together when a long loop fade needs the time. */
function _getWindowsBeforeLoopFade(loopFade: number): Windows {
  const { from: start } = WINDOWS.cast;
  const latestRest = LOOP_FRAMES - 1 - loopFade - HOLD_FRAMES;
  const squeeze = Math.min(
    1,
    (latestRest - start) / (WINDOWS.settle.to - start),
  );
  const getWindow = ({ from, to }: BallotSpan): BallotSpan => {
    return {
      from: start + (from - start) * squeeze,
      to: start + (to - start) * squeeze,
    };
  };
  return {
    cast: getWindow(WINDOWS.cast),
    open: getWindow(WINDOWS.open),
    extract: getWindow(WINDOWS.extract),
    clear: getWindow(WINDOWS.clear),
    settle: getWindow(WINDOWS.settle),
  };
}

/** One move that starts at a frame and stays within the length of a window. */
function _getSpan({
  from,
  duration,
  window,
}: Readonly<{
  from: number;
  duration: number;
  window: BallotSpan;
}>): BallotSpan {
  return { from, to: from + Math.min(duration, window.to - window.from) };
}

/**
 * Frames of every step under one theme's motion. Each step has a window that
 * its papers share, so a slow tempo or a wide stagger draws the papers closer
 * together and never changes the order of the steps. A long loop fade draws
 * all windows together to keep the reading hold. Read by
 * `getBallotSceneFromFrame`.
 */
export function getBallotScheduleFromMotion({
  motion,
  numPapers,
}: Readonly<{ motion: BallotMotion; numPapers: number }>): BallotSchedule {
  const windows = _getWindowsBeforeLoopFade(motion.loopFade.graphic);
  const papers = { numPapers, step: motion.scaleStagger(3) };
  const move = { ...papers, duration: motion.scale(14) };
  const cast = _getWave({ ...move, window: windows.cast });
  const extract = _getWave({
    ...papers,
    window: windows.extract,
    duration: motion.whip,
  });
  const clear = _getSpan({
    from: _getWaveEnd({ wave: extract, numPapers }),
    duration: motion.press.duration,
    window: windows.clear,
  });
  const settle = _getWave({
    ...move,
    window: {
      from: Math.max(windows.settle.from, clear.to),
      to: windows.settle.to,
    },
  });
  return {
    mark: _getMarkWave({ motion, numPapers }),
    cast,
    sealedAt: _getWaveEnd({ wave: cast, numPapers }),
    open: _getSpan({
      from: windows.open.from,
      duration: motion.chip,
      window: windows.open,
    }),
    extract,
    clear,
    settle,
    settledAt: _getWaveEnd({ wave: settle, numPapers }),
  };
}
