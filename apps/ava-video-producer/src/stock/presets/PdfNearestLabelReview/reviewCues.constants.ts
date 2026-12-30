/** When something fades in, as `CueFadeIn` takes it. */
type FadeIn = {
  /** The first frame it is seen on. */
  cue: number;
  /** The frame it stands by. */
  last: number;
  /** The step of the theme's motion it takes as long as. */
  step: "reveal";
};

/** When something grows, as `useCueTravel` takes it. */
export type Travel = {
  /** The first frame it is seen on. */
  cue: number;
  /** The frame it has arrived by. */
  last: number;
};

/** The headings, the figure on its page and the two names. */
export const SETUP_CUE: FadeIn = { cue: 12, last: 27, step: "reveal" };
/** Both distances grow from the figure at once. */
export const MEASURE_CUE: Travel = { cue: 29, last: 50 };
/** The distances as numbers. */
export const DISTANCE_CUE: FadeIn = { cue: 50, last: 58, step: "reveal" };
/** The ratio of the distances. */
export const RATIO_CUE: FadeIn = { cue: 61, last: 72, step: "reveal" };
/** The frame a call that is too close is named on. */
export const VERDICT_CUE = 95;
/** The frame the chosen card stands out on. */
export const CHOICE_CUE = 96;
/** The line from the choice to the result. */
export const CHOICE_LINE_CUE: Travel = { cue: 97, last: 104 };
/** The bracket around both names when nobody chose. */
export const OPEN_CUE: FadeIn = { cue: 97, last: 103, step: "reveal" };
/** The panel of the result with its rows. */
export const RESULT_CUE: FadeIn = { cue: 104, last: 111, step: "reveal" };
