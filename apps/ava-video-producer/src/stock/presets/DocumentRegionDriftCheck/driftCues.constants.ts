/** When something fades in, as `CueFadeIn` takes it. */
type FadeIn = {
  /** The first frame it is seen on. */
  cue: number;
  /** The frame it stands by. */
  last: number;
  /** The step of the theme's motion it takes as long as. */
  step: "reveal";
};

/** The pages, their names and both rows, still without an answer. */
export const SETUP_CUE: FadeIn = { cue: 12, last: 27, step: "reveal" };
/** The current page comes in beside the saved one. */
export const ENTRY_CUE: Omit<FadeIn, "step"> = { cue: 13, last: 47 };
/** What stands where the current page came through. */
export const SETTLED_CUE: FadeIn = { cue: 47, last: 50, step: "reveal" };
/** The answer of each row. */
export const ROW_CUES: Record<"header" | "fingerprint", FadeIn> = {
  header: { cue: 51, last: 60, step: "reveal" },
  fingerprint: { cue: 78, last: 87, step: "reveal" },
};
/** The frame the verdict is given on, words and accent at once. */
export const VERDICT_CUE = 102;
