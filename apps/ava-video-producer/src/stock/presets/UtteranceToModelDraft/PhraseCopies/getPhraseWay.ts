import {
  CAPTION_BAND,
  CARD,
  CARD_PADDING,
  getCardPlace,
  type Point,
} from "../draftLayout";
import { getSentenceStrip } from "../useSentenceParts";
import type { DraftItem } from "../getDraftItems";
import type { PlacedPhrasePart } from "../getPhrasePositionsFromSentenceParts";
import type { Input } from "../UtteranceToModelDraft.schema";

/** From the end of the sentence's strip to a phrase that has just left it. */
const START_DROP = 19;
/** From the top of the caption's strip to the turn of the way behind it. */
const TURN_DROP = 14;
/** Beside the entity on top, on the way to the one under it. */
const SIDE_X = 330;

type GetPhraseWayOptions = {
  input: Input;
  item: DraftItem;
  part: PlacedPhrasePart;
  parts: readonly PlacedPhrasePart[];
  /** The first baseline of the card's label, from the top of the card. */
  baseline: number;
};

/**
 * The way of a phrase, by the place its text starts from, or by the middle of
 * the text for a relation. It leaves under its words, turns behind the title
 * of the draft and comes down over its card. The lower one of two entities is
 * reached from the side, past the card that already stands over it.
 */
export function getPhraseWay({
  input,
  item,
  part,
  parts,
  baseline,
}: Readonly<GetPhraseWayOptions>): Point[] {
  const isCentered = item.kind === "relationships";
  const place = getCardPlace({ input, item });
  const strip = getSentenceStrip(parts);
  const start = {
    x: part.x + (isCentered ? part.width / 2 : 0),
    y: strip.y + strip.height + START_DROP,
  };
  const end = {
    x: place.x + (isCentered ? CARD.width / 2 : CARD_PADDING),
    y: place.y + baseline,
  };
  const turnY = CAPTION_BAND.y + TURN_DROP;
  const isUnderCard =
    input.modelLayout === "stacked" &&
    item.kind === "entities" &&
    item.index === 1;
  return isUnderCard
    ? [start, { x: SIDE_X, y: turnY }, { x: SIDE_X, y: end.y }, end]
    : [start, { x: end.x, y: turnY }, end];
}
