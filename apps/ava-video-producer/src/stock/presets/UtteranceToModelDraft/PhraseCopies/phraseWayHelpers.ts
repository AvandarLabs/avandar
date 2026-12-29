import {
  CARD,
  CARD_PADDING,
  getCardPlace,
  type Edges,
  type Point,
} from "../draftLayoutHelpers";
import { getSentenceStrip } from "../getSentenceStrip";
import type { DraftItem } from "../getDraftItems";
import type { PlacedPhrasePart } from "../getPhrasePositionsFromSentenceParts";
import type { Input } from "../UtteranceToModelDraft.schema";

/** What a phrase keeps free to the sentence it leaves, and to a title. */
const GAP = { sentence: 2, title: 1 };
/** Beside the entity on top, on the way to the one under it. */
const SIDE_X = 330;

/**
 * Where a phrase comes down: where the text of its card's label starts, or
 * the middle of that text for a relation.
 */
export function getPhraseEnd({
  input,
  item,
  baseline,
}: Readonly<{
  input: Input;
  item: DraftItem;
  /** The first baseline of the card's label, from the top of the card. */
  baseline: number;
}>): Point {
  const { x, y } = getCardPlace({ input, item });
  const isCentered = item.kind === "relationships";
  return {
    x: x + (isCentered ? CARD.width / 2 : CARD_PADDING),
    y: y + baseline,
  };
}

type GetPhraseWayOptions = {
  input: Input;
  item: DraftItem;
  part: PlacedPhrasePart;
  parts: readonly PlacedPhrasePart[];
  end: Point;
  /** All that the slip of the phrase paints, from the point of its text. */
  slip: Edges;
  /** The part of the stage that the draft's title keeps for itself. */
  title: Edges;
};

/** Whether an entity's card stands under the one of the other entity. */
function _isLowerEntity({
  input: { modelLayout },
  item: { kind, index },
}: Readonly<Pick<GetPhraseWayOptions, "input" | "item">>): boolean {
  return modelLayout === "stacked" && kind === "entities" && index === 1;
}

/** The turn a phrase takes between the title and its card, if it needs one. */
function _getTurns({
  under,
  end,
  ...goal
}: Readonly<
  Pick<GetPhraseWayOptions, "input" | "item" | "end"> & {
    /** The point beside the title where the phrase is all under it. */
    under: Point;
  }
>): Point[] {
  // A relation comes straight down between the cards of both entities.
  if (goal.item.kind === "relationships") {
    return [{ x: end.x, y: under.y }];
  }
  return _isLowerEntity(goal) ? [{ x: SIDE_X, y: end.y }] : [];
}

/**
 * The way of a phrase, by the point of its text. It leaves under its own
 * words, stays over the title of the draft until it is beside it, passes it
 * there and comes down over its card. The lower one of two entities is reached
 * from the side, past the card that already stands over it. Where there is no
 * room over the title, a phrase leaves the sentence beside it.
 */
export function getPhraseWay({
  part,
  parts,
  slip,
  title,
  ...goal
}: Readonly<GetPhraseWayOptions>): Point[] {
  const { item, end } = goal;
  const strip = getSentenceStrip(parts);
  const isCentered = item.kind === "relationships";
  const own = part.x + (isCentered ? part.width / 2 : 0);
  const top = strip.y + strip.height + GAP.sentence - slip.top;
  const over = title.top - GAP.title - slip.bottom;
  const beside = title.right + GAP.title - slip.left;
  const passing = Math.max(beside, _isLowerEntity(goal) ? SIDE_X : end.x);
  const under = { x: passing, y: title.bottom + GAP.title - slip.top };
  return [
    { x: over < top ? Math.max(own, beside) : own, y: top },
    { x: passing, y: Math.max(top, over) },
    under,
    ..._getTurns({ ...goal, under }),
    end,
  ];
}
