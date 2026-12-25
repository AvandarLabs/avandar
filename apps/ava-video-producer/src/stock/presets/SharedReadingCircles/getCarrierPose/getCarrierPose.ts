import { Motion } from "../../../../motion";
import { READING_CUES } from "../readingCues.constants";
import { getCarrierSide, READING_PLACES } from "../readingPlaces.constants";
import type { TableCues } from "../readingCues.constants";
import type { Input } from "../SharedReadingCircles.schema";

type Point = { x: number; y: number };
type Seat = Point & { backY: number };

/** A reader. A hand that is on its way or on a book is drawn on its own. */
export type Pose = Point & {
  posture: "standing" | "seated" | "walking";
  /** The hand, from the shoulder. */
  hand?: Point;
};

/** The reader who fetches a book, and the book. */
export type CarrierPose = { reader: Pose; book: Point };

/** Eased progress between two frames. */
export type GetProgress = (span: readonly [from: number, to: number]) => number;

type Options = {
  cues: TableCues;
  frame: number;
  getProgress: GetProgress;
  shelf: Input["startingShelf"];
  seat: Seat;
  tableX: number;
  /** Where the book stands on the shelf. */
  from: Point;
};

type Route = { reader: Point; book: Point };

const { grip, lane, shelf: places, table } = READING_PLACES;
/** How large people are, of the size in which `PersonGlyph` is drawn. */
export const READER_SIZE = 40;
const SCALE = READER_SIZE / 48;
/** The hands of a person who holds nothing, in the units of `PersonGlyph`. */
const RESTING_HANDS = {
  standing: { x: 10, y: 5 },
  seated: { left: { x: 10, y: 3 }, right: { x: 11, y: 4 } },
};

/** Straight up to the shelf over the own table, and down with the book. */
function _getFrontRoute({
  cues: { landed, lift, reach },
  getProgress,
  seat,
  from,
}: Readonly<Options>): Route {
  const walk = getProgress([READING_CUES.setOut, reach]);
  const carry = getProgress([lift, landed]);
  return {
    reader: {
      x: seat.x,
      y:
        carry > 0
          ? Motion.mix({ t: carry, from: lane.reader, to: seat.y })
          : Motion.mix({ t: walk, from: seat.backY, to: lane.reader }),
    },
    book: {
      x: from.x,
      y: Motion.mix({ t: carry, from: from.y, to: table.y }),
    },
  };
}

/** Up to the lane over all tables, along it, and down at the own table. */
function _getSideRoute({
  cues: { landed, reach },
  getProgress,
  seat,
  tableX,
  from,
}: Readonly<Options>): Route {
  const { arrived, lift, lower, risen, travel } = READING_CUES.side;
  const rise = getProgress([reach + lift, reach + risen]);
  const along = getProgress([reach + travel, reach + arrived]);
  const down = getProgress([reach + lower, landed]);
  const getHeight = (
    heights: Readonly<{ shelf: number; lane: number; table: number }>,
  ): number => {
    return down > 0
      ? Motion.mix({ t: down, from: heights.lane, to: heights.table })
      : Motion.mix({ t: rise, from: heights.shelf, to: heights.lane });
  };
  return {
    reader: {
      x: Motion.mix({ t: along, from: places.readerX, to: seat.x }),
      y: getHeight({
        shelf: from.y + lane.reader - lane.book,
        lane: lane.reader,
        table: seat.y,
      }),
    },
    book: {
      x: Motion.mix({ t: along, from: from.x, to: tableX }),
      y: getHeight({ shelf: from.y, lane: lane.book, table: table.y }),
    },
  };
}

function _getPosture({
  cues: { landed, lift, reach },
  frame,
  shelf,
}: Readonly<Options>): Pose["posture"] {
  if (frame >= landed) {
    return "seated";
  }
  if (shelf === "front" && frame < reach) {
    return frame <= READING_CUES.setOut ? "seated" : "walking";
  }
  return frame <= lift ? "standing" : "walking";
}

/** The hand reaches the book before it moves, and lets go once it is down. */
function _getHand({
  options: { cues, frame, getProgress, shelf },
  route: { reader, book },
}: Readonly<{ options: Readonly<Options>; route: Route }>): Point | undefined {
  const released = cues.landed + READING_CUES.release;
  if (frame <= cues.reach || frame >= released) {
    return undefined;
  }
  const side = getCarrierSide(shelf);
  const { standing, seated } = RESTING_HANDS;
  const resting =
    frame < cues.landed ? standing : side > 0 ? seated.left : seated.right;
  const hold =
    frame < cues.landed
      ? getProgress([cues.reach, cues.lift])
      : 1 - getProgress([cues.landed, released]);
  return {
    x: Motion.mix({
      t: hold,
      from: -side * resting.x * SCALE,
      to: book.x + side * READING_PLACES.book.closed - reader.x,
    }),
    y: Motion.mix({
      t: hold,
      from: resting.y * SCALE,
      to: book.y - grip - reader.y,
    }),
  };
}

/**
 * A group's first reader on the way from the shelf to their seat, and the book
 * in their hand. From lift to landing the hand is on the edge of the book.
 */
export function getCarrierPose(options: Readonly<Options>): CarrierPose {
  const route =
    options.shelf === "front"
      ? _getFrontRoute(options)
      : _getSideRoute(options);
  return {
    book: route.book,
    reader: {
      ...route.reader,
      posture: _getPosture(options),
      hand: _getHand({ options, route }),
    },
  };
}
