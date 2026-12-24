import { Motion } from "../../../motion";
import type { Input } from "./DuplicateReviewStack.schema";

/** An upright box in canvas units. */
export type DuplicateBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** How far the review has come on one frame. */
export type DuplicateProgress = {
  /** From 0 to 1, until the cards of a group are in line. */
  aligned: number;
  /** Whether the authored outcome shows. */
  isDecided: boolean;
  /** From 0 to 1, until the cards are stacked or side by side. */
  folded: number;
};

/** One record's card and where it is in the input. */
export type DuplicateCard = DuplicateBox & {
  group: Input["groups"][number];
  groupIndex: number;
  record: Input["groups"][number]["records"][number];
  index: number;
  /** Whether it shows as the retained one. Never before the outcome does. */
  isRetained: boolean;
};

/** Where a group's cards and its heading start from. */
export type DuplicateGroupPlace = {
  x: number;
  /** The top of its first card. */
  y: number;
  /** How wide its frame is, around its column or over three cards. */
  width: number;
  /** Its frame fades while it goes past the cards of another group. */
  frameOpacity: number;
};

/** The row of a card its compared value stands in, from the card's top. */
export const VALUE_ROW: {
  /** Under the room of the record's name. */
  top: number;
  /** Ends above the record's ID. */
  height: number;
} = { top: 62, height: 21 };

const CARD_HEIGHT = 112;
const COLUMN = { left: 44, top: 200, step: 456, rowStep: 124, width: 400 };
/** Three cards and the 4 units between them fill the picture's width. */
const PAIR = { left: 30, top: 192, step: 300, groupStep: 240, width: 296 };
/** A group's frame has room for its stack, or ends with the third card. */
const FRAME_WIDTH = { from: 432, to: 904 };
/** How far each closed alternative sticks out under the one before it. */
const TAB = { across: 12, down: 28 };
/** How far each card is out of line before the values are compared. */
const OUT_OF_LINE = 8;

/** Where a group stands, in its column or in its row of the comparison. */
export function getDuplicateGroupPlaceFromProgress({
  input,
  groupIndex,
  folded,
}: Readonly<{
  input: Input;
  groupIndex: number;
  folded: number;
}>): DuplicateGroupPlace {
  const t = input.finalView === "comparison-pair" ? folded : 0;
  return {
    x: Motion.mix({
      t,
      from: COLUMN.left + groupIndex * COLUMN.step,
      to: PAIR.left,
    }),
    y: Motion.mix({
      t,
      from: COLUMN.top,
      to: PAIR.top + groupIndex * PAIR.groupStep,
    }),
    width: Motion.mix({ t, ...FRAME_WIDTH }),
    frameOpacity: groupIndex === 0 ? 1 : (1 - 2 * t) ** 2,
  };
}

type CardPlace = Pick<DuplicateCard, "group" | "groupIndex" | "index">;

/** Where a card stands in the end, from the authored view and outcome. */
function _getLastBox({
  card: { group, groupIndex, index },
  input,
}: Readonly<{ card: CardPlace; input: Input }>): DuplicateBox {
  if (input.finalView === "comparison-pair") {
    return {
      x: PAIR.left + index * PAIR.step,
      y: PAIR.top + groupIndex * PAIR.groupStep,
      width: PAIR.width,
      height: CARD_HEIGHT,
    };
  }
  const retainedIndex = group.records.findIndex(({ id }) => {
    return id === group.retainedId;
  });
  // The retained card is in front. The others keep their order behind it.
  const depth =
    index === retainedIndex ? 0 : index < retainedIndex ? index + 1 : index;
  const isOpen = retainedIndex < 0;
  return {
    x:
      COLUMN.left +
      groupIndex * COLUMN.step +
      (isOpen ? 0 : depth * TAB.across),
    y: COLUMN.top + (isOpen ? index * COLUMN.rowStep : depth * TAB.down),
    width: COLUMN.width,
    height: CARD_HEIGHT,
  };
}

function _getBox({
  card,
  input,
  progress: { aligned, folded },
}: Readonly<{
  card: CardPlace;
  input: Input;
  progress: DuplicateProgress;
}>): DuplicateBox {
  const last = _getLastBox({ card, input });
  const left = COLUMN.left + card.groupIndex * COLUMN.step;
  const x = left + (1 - aligned) * card.index * OUT_OF_LINE;
  const y = COLUMN.top + card.index * COLUMN.rowStep;
  return {
    x: Motion.mix({ t: folded, from: x, to: last.x }),
    y: Motion.mix({ t: folded, from: y, to: last.y }),
    width: Motion.mix({ t: folded, from: COLUMN.width, to: last.width }),
    height: CARD_HEIGHT,
  };
}

/**
 * Every record's card on one frame, from the back to the front. The order is
 * the input's until the outcome shows. From then on the retained card of each
 * group is in front, and an earlier alternative is in front of a later one.
 */
export function getDuplicateCardsFromProgress({
  input,
  progress,
}: Readonly<{ input: Input; progress: DuplicateProgress }>): DuplicateCard[] {
  const { isDecided } = progress;
  const groups = input.groups.map((group, groupIndex) => {
    const cards = group.records.map((record, index) => {
      const card = { group, groupIndex, record, index };
      return {
        ...card,
        ..._getBox({ card, input, progress }),
        isRetained: isDecided && record.id === group.retainedId,
      };
    });
    const isStacked = isDecided && group.retainedId !== null;
    return isStacked ? cards.reverse() : cards;
  });
  const cards = groups.flat();
  return [
    ...cards.filter(({ isRetained }) => {
      return !isRetained;
    }),
    ...cards.filter(({ isRetained }) => {
      return isRetained;
    }),
  ];
}
