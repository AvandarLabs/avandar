import {
  getShelfRows,
  ROOM_FOR_UNIT,
  type ShelfPrint,
  type ShelfRows,
} from "./getShelfRows";
import { FEET, NAME } from "./shopLayout.constants";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { Point } from "../shopMotion/getPointOnPath";

/** Where everything in the shop stands, from one set of anchors. */
export type ShopLayout = {
  shelf: Pick<ShelfRows, "boards"> & { left: number; right: number };
  /** The middle of every place of a row that a unit can stand in. */
  slots: Point[][];
  /** The first baseline of each name, and where its room ends. */
  names: Array<Point & { bottom: number; numLines: number }>;
  /** The right end of each count's baseline. */
  counts: Point[];
  retailer: { atShelf: number; atCarrier: number };
  shopper: { atStation: number; atShelf: number };
  carrier: {
    /** The left end of its deck. */
    left: number;
    deck: number;
    /** Where each load stands at the dock, in the order it is taken. */
    units: Point[];
    /** How far to the right of the dock it starts. */
    away: number;
  };
  counter: { left: number; right: number; y: number; slip: Point };
  basket: {
    /** Its left end, seen from the shopper. */
    left: number;
    width: number;
    rim: number;
    bottom: number;
    /** Where each pick ends, in order, with the shopper at the shelf. */
    units: Point[];
  };
};

type Shelf = Pick<ShopLayout, "shelf" | "slots" | "names" | "counts">;
type LayoutOptions = { goods: Input["goods"]; print: ShelfPrint };

/** The middle of the shelf. */
const CENTER = 430;
const SHELF_WIDTH = { least: 148, most: 200 } as const;
/** From a board up to the middle of a unit on it. */
const UNIT_MIDDLE = 21;
/** How wide a printed digit is at most, per size of type. */
const DIGIT_WIDTH = 0.64;
/** The carrier's load: from one unit to the next, across and up. */
const STACK_PITCH = 32;
/** From one unit in the basket to the next. */
const BASKET_PITCH = 30;
/** The basket's left end, seen from the shopper. */
const BASKET_LEFT = -140;

/** The shelf with its rows, its places for units, and its print. */
function _getShelf({ goods, print }: Readonly<LayoutOptions>): Shelf {
  const numSlots = Math.max(
    ...goods.map(({ openingUnits, incomingUnits }) => {
      return openingUnits + incomingUnits;
    }),
  );
  const pitch = numSlots > 4 ? 33 : 36;
  const wanted = Math.max(
    SHELF_WIDTH.least,
    numSlots * pitch + 8,
    NAME.width + 16 + print.countSize * DIGIT_WIDTH,
  );
  const halfWidth = Math.min(SHELF_WIDTH.most, wanted) / 2;
  const [left, right] = [CENTER - halfWidth, CENTER + halfWidth];
  const { boards, nameBaseline, countBaseline } = getShelfRows(print);
  return {
    shelf: { left, right, boards },
    slots: goods.map((_good, row) => {
      return Array.from({ length: numSlots }, (_, index) => {
        return {
          x: CENTER + (index - (numSlots - 1) / 2) * pitch,
          y: boards[row + 1] - UNIT_MIDDLE,
        };
      });
    }),
    names: print.numNameLines.map((numLines, row) => {
      return {
        x: left + 4,
        y: boards[row] + nameBaseline,
        bottom: boards[row + 1] - ROOM_FOR_UNIT,
        numLines,
      };
    }),
    counts: goods.map((_good, row) => {
      return { x: right - 6, y: boards[row] + countBaseline };
    }),
  };
}

/** The carrier, with its load in two columns. The top left goes first. */
function _getCarrier({
  goods,
  left,
}: Readonly<{
  goods: Input["goods"];
  left: number;
}>): ShopLayout["carrier"] {
  const deck = FEET - 20;
  const numLoads = goods.reduce((sum, { incomingUnits }) => {
    return sum + incomingUnits;
  }, 0);
  return {
    left,
    deck,
    units: Array.from({ length: numLoads }, (_, ordinal) => {
      const numBelow = numLoads - 1 - ordinal;
      const isAlone = ordinal === 0 && numLoads % 2 === 1;
      const column = numBelow % 2 === 1 || isAlone ? 0 : 1;
      return {
        x: left + 17 + column * STACK_PITCH,
        y: deck - 18 - Math.floor(numBelow / 2) * STACK_PITCH,
      };
    }),
    away: 120,
  };
}

/**
 * Where the shelf, the people, the carrier, the counter and the basket stand
 * for an input. The shelf is open at both ends: goods come in from the
 * carrier on its right and go out to the basket on its left, so no unit has
 * to pass a board, another unit or the other person.
 */
export function getShopLayout({
  goods,
  print,
}: Readonly<LayoutOptions>): ShopLayout {
  const shelf = _getShelf({ goods, print });
  const { left, right } = shelf.shelf;
  const shopperX = left - 52;
  const counter = { left: right + 92, right: right + 192, y: FEET - 150 };
  return {
    ...shelf,
    retailer: { atShelf: right + 54, atCarrier: right + 62 },
    shopper: { atStation: shopperX - 90, atShelf: shopperX },
    carrier: _getCarrier({ goods, left: right + 118 }),
    counter: {
      ...counter,
      slip: { x: counter.left + 6, y: counter.y - 26 },
    },
    basket: {
      left: BASKET_LEFT,
      width: 110,
      rim: FEET - 36,
      bottom: FEET - 6,
      units: Array.from({ length: 3 }, (_, index) => {
        return {
          x: shopperX + BASKET_LEFT + 25 + index * BASKET_PITCH,
          y: FEET - 22,
        };
      }),
    },
  };
}
