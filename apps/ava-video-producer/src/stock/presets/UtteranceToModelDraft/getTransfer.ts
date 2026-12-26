import type { DraftItem, DraftKind } from "./getDraftItems";

/** When a phrase is on its way from the sentence to its card. */
export type Transfer = {
  /** The first frame it is seen beside the sentence. */
  cue: number;
  /** The frame its card takes its place. */
  land: number;
};

/** When something fades in, as `CueFadeIn` takes it. */
type FadeIn = {
  /** The first frame it is seen on. */
  cue: number;
  /** The frame it stands by. */
  last: number;
  /** The step of the theme's motion it takes as long as. */
  step: "reveal";
};

/** When a line is drawn. */
export type Drawing = {
  /** The first frame it is seen on. */
  cue: number;
  /** The frame it is complete by. */
  last: number;
  /** The frames it takes at the usual tempo. */
  frames: number;
};

/** The sentence, the titles and the empty places. */
export const SETUP_CUE: FadeIn = { cue: 12, last: 27, step: "reveal" };
/** The lines under the phrases that become cards. */
export const UNDERLINE: Drawing = { cue: 24, last: 37, frames: 12 };
/** The arrow, once both things and the word between them stand. */
export const ARROW: Drawing = { cue: 100, last: 107, frames: 7 };
/** The line from an attribute to what it belongs to, once both stand. */
export const ATTRIBUTE_LINE: Drawing = { cue: 122, last: 130, frames: 8 };
/** The frame that shows who reviews the draft and what they decided. */
export const REVIEW_CUE = 131;

/** One phrase after the other, so that every card can be read as it comes. */
const TRANSFERS: Record<DraftKind, readonly Transfer[]> = {
  entities: [
    { cue: 39, land: 56 },
    { cue: 59, land: 76 },
  ],
  relationships: [{ cue: 79, land: 99 }],
  attributes: [{ cue: 108, land: 121 }],
};

/** When the phrase of an item travels. */
export function getTransfer({ kind, index }: Readonly<DraftItem>): Transfer {
  return TRANSFERS[kind][index];
}
