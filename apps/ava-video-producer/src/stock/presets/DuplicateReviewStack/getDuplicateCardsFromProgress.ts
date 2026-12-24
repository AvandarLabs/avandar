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
  /** From 0 to 1, until the alternatives closed in or a row is level. */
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
/** A column's frame has room for its stack, a row's ends with a third card. */
const FRAME_WIDTH = { column: 432, row: 904 };
/** How far each closed alternative sticks out under the one before it. */
const TAB = { across: 12, down: 28 };
/**
 * The stairs a row of the pair view stands on while it is compared: how far
 * its last card is over the first one, under the group's name, and how much
 * farther apart the cards are for each of the three that is not there.
 */
const STAIRS = { height: 40, gap: 150 };
/** The most records a group has. */
const MOST_RECORDS = 3;
/** How far each card is out of line before the values are compared. */
const OUT_OF_LINE = 8;

/** Where a group stands: in a column, or in a row of the pair view. */
export function getDuplicateGroupPlace({
  input,
  groupIndex,
}: Readonly<{ input: Input; groupIndex: number }>): DuplicateGroupPlace {
  return input.finalView === "comparison-pair"
    ? {
        x: PAIR.left,
        y: PAIR.top + groupIndex * PAIR.groupStep,
        width: FRAME_WIDTH.row,
      }
    : {
        x: COLUMN.left + groupIndex * COLUMN.step,
        y: COLUMN.top,
        width: FRAME_WIDTH.column,
      };
}

type CardPlace = Pick<DuplicateCard, "group" | "groupIndex" | "index">;

/** Where a resolved group's card stands once the alternatives closed in. */
function _getStackedBox({
  card: { group, index },
  place: { x, y },
}: Readonly<{ card: CardPlace; place: DuplicateGroupPlace }>): Pick<
  DuplicateBox,
  "x" | "y"
> {
  const retainedIndex = group.records.findIndex(({ id }) => {
    return id === group.retainedId;
  });
  // The retained card is in front. The others keep their order behind it.
  const depth =
    index === retainedIndex ? 0 : index < retainedIndex ? index + 1 : index;
  return { x: x + depth * TAB.across, y: y + depth * TAB.down };
}

/**
 * How far a card of the pair view is from its place in the level row, on the
 * stairs it is compared on. No card stands over or under another one there or
 * on its way, so its role always has free space right under it.
 */
function _getStair({ group, index }: CardPlace): Pick<DuplicateBox, "x" | "y"> {
  const numRecords = group.records.length;
  return {
    x: index * STAIRS.gap * (MOST_RECORDS - numRecords),
    y: (-index * STAIRS.height) / Math.max(1, numRecords - 1),
  };
}

/**
 * The cards of the pair view stand on stairs and come down into a level row.
 * The others stand in columns until the alternatives close in.
 */
function _getBox({
  card,
  input,
  progress: { aligned, folded },
}: Readonly<{
  card: CardPlace;
  input: Input;
  progress: DuplicateProgress;
}>): DuplicateBox {
  const { index, group, groupIndex } = card;
  const place = getDuplicateGroupPlace({ input, groupIndex });
  const shift = (1 - aligned) * index * OUT_OF_LINE;
  if (input.finalView === "comparison-pair") {
    const stair = _getStair(card);
    const left = 1 - folded;
    return {
      x: place.x + index * PAIR.step + stair.x * left,
      y: place.y + stair.y * left + shift,
      width: PAIR.width,
      height: CARD_HEIGHT,
    };
  }
  const x = place.x + shift;
  const y = place.y + index * COLUMN.rowStep;
  const last =
    group.retainedId === null
      ? { x: place.x, y }
      : _getStackedBox({ card, place });
  return {
    x: Motion.mix({ t: folded, from: x, to: last.x }),
    y: Motion.mix({ t: folded, from: y, to: last.y }),
    width: COLUMN.width,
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
