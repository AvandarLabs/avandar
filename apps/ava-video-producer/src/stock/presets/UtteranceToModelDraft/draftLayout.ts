import { match } from "ts-pattern";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { LabelRoom } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { DraftItem } from "./getDraftItems";
import type { Input } from "./UtteranceToModelDraft.schema";

/** A place on the stage. */
export type Point = { x: number; y: number };

/** The four sides of what is painted, on the stage or from a point. */
export type Edges = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

/** Words on a card, and their room from the top of it. */
export type CardRoom = Pick<
  LabelRoom,
  "text" | "fontSize" | "maxLines" | "y" | "bottom"
>;

/** The size of every card. */
export const CARD: Pick<StockTextRectangle, "width" | "height"> = {
  width: 254,
  height: 96,
};
/** What the cards keep free at their left and right side. */
export const CARD_PADDING = 12;
/** The rooms of a card's role and of its label, from the top of the card. */
export const CARD_ROOMS: Record<
  "role" | "label",
  Pick<CardRoom, "maxLines" | "y" | "bottom">
> = {
  role: { y: 19, bottom: 40, maxLines: 2 },
  label: { y: 53, bottom: 93, maxLines: 3 },
};
/** The strip the draft's title stands in. */
export const CAPTION_BAND: StockTextRectangle = {
  ...{ x: 44, y: 208 },
  ...{ width: 896, height: 48 },
};

/** Both entities on either side of their relation, in one row. */
const ROW = { left: 60, middle: 365, right: 670, y: 318 };
/** The same row where an attribute stands over its owner. */
const ROW_UNDER_ATTRIBUTE = { ...ROW, y: 398 };
const ATTRIBUTE_Y = 266;
/** Both entities on the left, one under the other. */
const STACK = {
  left: 60,
  tops: [275, 395],
  relation: { x: 400, y: 326 },
  attributeX: 690,
  /** How far the relation's line goes to the right of the entities. */
  lineX: 370,
  /** Where that line meets an entity, from its top. */
  lineY: 39,
  /** Where an attribute's line leaves the entity on top, and the other one. */
  attributeLineYs: [17, 79],
};
/** Lines beside the cards that stand under each other. */
const SIDE_LINES = { left: 50, right: 934 };

const HALF_WIDTH = CARD.width / 2;
const HALF_HEIGHT = CARD.height / 2;

function _getRow({ draft }: Readonly<Input>): typeof ROW {
  return draft.attributes.length > 0 ? ROW_UNDER_ATTRIBUTE : ROW;
}

function _getEntityIndex({
  input,
  entityId,
}: Readonly<{ input: Input; entityId: string }>): number {
  return entityId === input.draft.entities[0].id ? 0 : 1;
}

/** The upper left corner of the card an item gets. */
export function getCardPlace({
  input,
  item,
}: Readonly<{ input: Input; item: DraftItem }>): Point {
  const { kind, index, entityId } = item;
  const owner = entityId ? _getEntityIndex({ input, entityId }) : index;
  if (input.modelLayout === "stacked") {
    return match(kind)
      .with("relationships", () => {
        return STACK.relation;
      })
      .with("entities", () => {
        return { x: STACK.left, y: STACK.tops[owner] };
      })
      .with("attributes", () => {
        return { x: STACK.attributeX, y: STACK.tops[owner] };
      })
      .exhaustive();
  }
  const { left, middle, right, y } = _getRow(input);
  const x = owner === 0 ? left : right;
  return match(kind)
    .with("relationships", () => {
      return { x: middle, y };
    })
    .with("entities", () => {
      return { x, y };
    })
    .with("attributes", () => {
      return { x, y: ATTRIBUTE_Y };
    })
    .exhaustive();
}

/** The line between two entities, on its way from the first to the second. */
export type RelationLine = {
  /** The stretches of the line, in the order in which it is drawn. */
  stretches: ReadonlyArray<readonly Point[]>;
  /** The two ends of the arrowhead. Its tip is where the line ends. */
  head: readonly [Point, Point];
  /** What ties the word to the line where it does not stand on it. */
  hinge?: readonly [Point, Point];
  /** Where the line starts and ends, along the axis the entities are on. */
  source: number;
  target: number;
};

/** How far an arrowhead reaches back from its tip, and to either side. */
const HEAD = { back: 10, side: 5 };

/** The line around the side of two entities, one under the other. */
function _getStackedLine(isReversed: boolean): RelationLine {
  const x = STACK.left + CARD.width;
  const { lineX, relation } = STACK;
  const heights = STACK.tops.map((top) => {
    return top + STACK.lineY;
  });
  const [source, target] = isReversed ? [...heights].reverse() : heights;
  const back = x + HEAD.back;
  const middle = relation.y + HALF_HEIGHT;
  return {
    ...{ source, target },
    stretches: [
      [
        { x, y: source },
        { x: lineX, y: source },
        { x: lineX, y: target },
        { x, y: target },
      ],
    ],
    head: [
      { x: back, y: target - HEAD.side },
      { x: back, y: target + HEAD.side },
    ],
    hinge: [
      { x: lineX, y: middle },
      { x: relation.x, y: middle },
    ],
  };
}

/** The line along a row, which the relation's own card interrupts. */
function _getRowLine({
  row: { left, middle, right, y: top },
  isReversed,
}: Readonly<{ row: typeof ROW; isReversed: boolean }>): RelationLine {
  const y = top + HALF_HEIGHT;
  const edges = [left + CARD.width, middle, middle + CARD.width, right];
  const [source, before, after, target] = isReversed
    ? [...edges].reverse()
    : edges;
  const back = target + (isReversed ? HEAD.back : -HEAD.back);
  return {
    ...{ source, target },
    stretches: [
      [
        { x: source, y },
        { x: before, y },
      ],
      [
        { x: after, y },
        { x: target, y },
      ],
    ],
    head: [
      { x: back, y: y - HEAD.side },
      { x: back, y: y + HEAD.side },
    ],
  };
}

/** The line of the relation, from the entity it names first to the other. */
export function getRelationLine(input: Readonly<Input>): RelationLine {
  const [{ fromEntityId }] = input.draft.relationships;
  const isReversed = _getEntityIndex({ input, entityId: fromEntityId }) === 1;
  return input.modelLayout === "stacked"
    ? _getStackedLine(isReversed)
    : _getRowLine({ row: _getRow(input), isReversed });
}

/** The line from an attribute's owner to the attribute's own card. */
export function getAttributeLine({
  input,
  item,
}: Readonly<{ input: Input; item: DraftItem }>): readonly [Point, Point] {
  const owner = _getEntityIndex({ input, entityId: item.entityId ?? "" });
  if (input.modelLayout === "stacked") {
    const y = STACK.tops[owner] + STACK.attributeLineYs[owner];
    return [
      { x: STACK.left + CARD.width, y },
      { x: STACK.attributeX, y },
    ];
  }
  const { left, right, y } = _getRow(input);
  const x = (owner === 0 ? left : right) + HALF_WIDTH;
  return [
    { x, y },
    { x, y: ATTRIBUTE_Y + CARD.height },
  ];
}

/** What a guide keeps free on either side of the draft's title. */
const TITLE_MARGIN = 4;

/** Whether a line straight down at some place would run into the title. */
export function isBehindTitle({
  x,
  title,
}: Readonly<{ x: number; title: Edges }>): boolean {
  return x > title.left - TITLE_MARGIN && x < title.right + TITLE_MARGIN;
}

/**
 * Where a guide comes down on a card: on its middle, or right beside the title
 * where that is in the way and the card still reaches that far.
 */
function _getGuideX({
  left,
  title,
}: Readonly<{ left: number; title: Edges }>): number {
  const middle = left + HALF_WIDTH;
  const beside = title.right + TITLE_MARGIN;
  const isReached = beside <= left + CARD.width - CARD_PADDING;
  return isBehindTitle({ x: middle, title }) && isReached ? beside : middle;
}

/**
 * The way from the end of the title's strip to an item's card: straight down
 * onto it, or along the side of the stage where another card stands over it.
 */
export function getGuideWay({
  input,
  item,
  title,
}: Readonly<{
  input: Input;
  item: DraftItem;
  /** The part of the stage that the draft's title keeps for itself. */
  title: Edges;
}>): readonly Point[] {
  const { x, y } = getCardPlace({ input, item });
  const top = CAPTION_BAND.y + CAPTION_BAND.height;
  const isUnderCard =
    item.kind === "entities" &&
    (input.modelLayout === "stacked"
      ? item.index === 1
      : input.draft.attributes.some(({ entityId }) => {
          return entityId === item.id;
        }));
  if (!isUnderCard) {
    const guideX = _getGuideX({ left: x, title });
    return [
      { x: guideX, y: top },
      { x: guideX, y },
    ];
  }
  const isLeft = x === ROW.left;
  const side = isLeft ? SIDE_LINES.left : SIDE_LINES.right;
  const middle = y + HALF_HEIGHT;
  return [
    { x: side, y: top },
    { x: side, y: middle },
    { x: isLeft ? x : x + CARD.width, y: middle },
  ];
}
