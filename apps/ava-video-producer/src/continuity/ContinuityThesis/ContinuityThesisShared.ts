const UNDERLINE_CUE = 95;
const SLOWEST_TEMPO = 0.8;

/** Coordinates the thesis underline with its authored emphasis cue. */
export const ContinuityThesisShared = {
  /** Frame when the thesis emphasis underline starts drawing. */
  UNDERLINE_CUE,
  /**
   * The most frames a line drawn in `drawFrames` at normal tempo may take. A
   * beat keeps that much room free, so that a slow theme still finishes it.
   */
  getLongestDrawing: (drawFrames: number): number => {
    return drawFrames / SLOWEST_TEMPO;
  },
} as const;
