import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCarrierPose } from "./getCarrierPose/getCarrierPose";
import { getTableCues, READING_CUES } from "./readingCues.constants";
import {
  getCarrierSide,
  getSeat,
  getShelfPlace,
  getTableX,
} from "./readingPlaces.constants";
import type {
  CarrierPose,
  GetProgress,
  Pose,
} from "./getCarrierPose/getCarrierPose";
import type { Input } from "./SharedReadingCircles.schema";

/** One reader, and the chair that waits for them. */
export type ReaderState = {
  id: string;
  /** The position in the class, from 0. */
  index: number;
  pose: Pose;
  chair: { x: number; y: number; tilt: number };
};

/** One table with its book and its readers. */
export type TableState = {
  bookId: string;
  x: number;
  book: CarrierPose["book"] & { opening: number; pageTurn?: number };
  readers: ReaderState[];
  /** Whether the book is open, so that its readers can be counted. */
  isOpen: boolean;
  isPassageShown: boolean;
};

/** What every part of the picture reads of a frame. */
export type ReadingState = { tables: TableState[]; shelfOpacity: number };

/** How long chairs move, and an empty shelf fades, at usual tempo. */
const DURATION = { chairs: 40, shelf: 14 };
/** The most time that a shelf takes to fade in a slow theme. */
const LONGEST_FADE = 24;
/** The share of the way to the book that a chair turns. */
const TURN = 0.35;

type TableOptions = {
  input: Input;
  groupIndex: number;
  frame: number;
  /** How far the chairs have moved up. */
  chairs: number;
  getProgress: GetProgress;
};

type Seat = ReturnType<typeof getSeat>;

/** The readers of a group. `first` is the one who fetches the book. */
function _getReaders({
  options: { input, groupIndex, chairs },
  seats,
  first,
}: Readonly<{
  options: Readonly<TableOptions>;
  seats: readonly Seat[];
  first: Pose;
}>): ReaderState[] {
  const { learners, readingGroups, startingShelf: shelf } = input;
  return readingGroups[groupIndex].learnerIds.map((id, memberIndex) => {
    const seat = seats[memberIndex];
    const y = seat.backY + chairs * (seat.y - seat.backY);
    // Chairs on the left turn clockwise to the book from above, and those on
    // the right the other way.
    const isLeft = (memberIndex % 2 === 0) === getCarrierSide(shelf) < 0;
    const lean = Math.atan2(memberIndex < 2 ? 1 : -1, 1) * TURN * chairs;
    return {
      id,
      index: learners.findIndex((learner) => {
        return learner.id === id;
      }),
      pose: memberIndex === 0 ? first : { x: seat.x, y, posture: "seated" },
      chair: { x: seat.x, y, tilt: isLeft ? lean : -lean },
    };
  });
}

function _getTable(options: Readonly<TableOptions>): TableState {
  const { input, groupIndex, frame, getProgress } = options;
  const { books, readingGroups, startingShelf: shelf } = input;
  const { bookId, learnerIds } = readingGroups[groupIndex];
  const x = getTableX({ shelf, numTables: books.length, groupIndex });
  const cues = getTableCues({ shelf, groupIndex });
  const seats = learnerIds.map((_, memberIndex) => {
    return getSeat({ shelf, tableX: x, memberIndex });
  });
  const { book, reader } = getCarrierPose({
    ...{ cues, frame, getProgress, shelf },
    seat: seats[0],
    tableX: x,
    from: getShelfPlace({ shelf, tableX: x, groupIndex }),
  });
  const isTurning = frame > cues.turn && frame < cues.turned;
  return {
    bookId,
    x,
    book: {
      ...book,
      opening: getProgress([cues.opening, cues.opened]),
      pageTurn: isTurning ? getProgress([cues.turn, cues.turned]) : undefined,
    },
    isOpen: frame >= cues.opened,
    isPassageShown: frame >= cues.turn,
    readers: _getReaders({ options, seats, first: reader }),
  };
}

/** The state of a frame. Books land on their own cues in every theme. */
export function useReadingState({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): ReadingState {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const easing = getLandingEasingFromCurve(motion.travel.easing);
  const getProgress: GetProgress = ([from, to]) => {
    return getSteadyProgress({ frame, from, to, easing });
  };
  const { chairs: start, front } = READING_CUES;
  const longest = front.landed - start;
  const chairs = getProgress([
    start,
    start + Math.min(longest, motion.scale(DURATION.chairs)),
  ]);
  const { lift } = getTableCues({
    shelf: input.startingShelf,
    groupIndex: input.books.length - 1,
  });
  const fade = Math.min(LONGEST_FADE, motion.scale(DURATION.shelf));
  return {
    tables: input.readingGroups.map((_, groupIndex) => {
      return _getTable({ input, groupIndex, frame, chairs, getProgress });
    }),
    shelfOpacity: 1 - getProgress([lift, lift + fade]),
  };
}
