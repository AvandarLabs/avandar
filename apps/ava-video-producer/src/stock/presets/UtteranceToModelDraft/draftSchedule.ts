import type { DraftItem } from "./getDraftItems";
import type { Input } from "./UtteranceToModelDraft.schema";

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
type Drawing = {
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
/** The frames all phrases travel in, one after the other. */
const TRANSFERS = { cue: 49, frames: 48 };

/** When the phrase of an item travels. */
export function getTransfer({
  input,
  item,
}: Readonly<{ input: Input; item: DraftItem }>): Transfer {
  const { entities, relationships, attributes } = input.draft;
  const before = {
    entities: 0,
    relationships: entities.length,
    attributes: entities.length + relationships.length,
  }[item.kind];
  const count = entities.length + relationships.length + attributes.length;
  const frames = TRANSFERS.frames / count;
  const cue = TRANSFERS.cue + (before + item.index) * frames;
  return { cue, land: cue + frames };
}
