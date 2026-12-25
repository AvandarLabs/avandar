import {
  LETTER_RADIUS,
  MARKER_REACH,
  PLACE_RADIUS,
  TABLE,
} from "./coordinationPlan.constants";
import type { StagePoint } from "./coordinationPlan.types";

type Options = Readonly<{
  /** The centers of all places, in authored order. */
  centers: readonly StagePoint[];

  /** Every spot where a marker stands before or after the move. */
  slots: readonly StagePoint[];

  /** The way the carried marker goes. */
  carryPath: readonly StagePoint[];
}>;

/** The sides of a place a letter may stand on, the preferred ones first. */
const LETTER_ANGLES = [
  0, 180, 270, 90, 315, 45, 225, 135, 330, 30, 210, 150, 300, 60, 240, 120,
] as const;

/** How far from its place's center a letter may stand, the nearest first. */
const LETTER_DISTANCES = [28, 32, 37] as const;

/** Every spot a letter may take around its place, the preferred ones first. */
const LETTER_OFFSETS: readonly StagePoint[] = LETTER_DISTANCES.flatMap(
  (distance) => {
    return LETTER_ANGLES.map((angle) => {
      const radians = (angle * Math.PI) / 180;
      return {
        x: Math.round(Math.cos(radians) * distance),
        y: Math.round(Math.sin(radians) * distance),
      };
    });
  },
);

/** The radius of a letter's ring with its outline. */
const RING_REACH = LETTER_RADIUS + 0.5;

/** How much room makes a spot as good as any other. */
const ENOUGH_ROOM = 3;

/** What it counts as, at the most, that the carried marker passes a letter. */
const PASSING_COST = 1;

/** How much worse each later spot is, so equal spots keep their order. */
const ORDER_COST = 0.01;

/** The part of the table that letters stay on, clear of its rounded edge. */
const LETTER_FIELD = {
  left: TABLE.x + 3,
  right: TABLE.x + TABLE.width - 3,
  top: TABLE.y + 3,
  bottom: TABLE.y + TABLE.height - 50,
} as const;

/** Measures the room between a letter's ring and a marker. */
function _getRoomToMarker({
  letter,
  marker,
}: Readonly<Record<"letter" | "marker", StagePoint>>): number {
  return Math.max(
    Math.abs(marker.x - letter.x) - MARKER_REACH.x - RING_REACH,
    Math.abs(marker.y - letter.y) - MARKER_REACH.y - RING_REACH,
  );
}

/** Measures the least room a letter has on one spot. */
function _getRoom({
  letter,
  others,
  taken,
  slots,
  carryPath,
}: Readonly<
  Omit<Options, "centers"> & {
    letter: StagePoint;
    others: readonly StagePoint[];
    taken: readonly StagePoint[];
  }
>): number {
  const getDistance = (point: StagePoint) => {
    return Math.hypot(point.x - letter.x, point.y - letter.y);
  };
  const passing = Math.min(
    ...carryPath.map((marker) => {
      return _getRoomToMarker({ letter, marker });
    }),
  );
  return Math.min(
    ENOUGH_ROOM,
    letter.x - RING_REACH - LETTER_FIELD.left,
    LETTER_FIELD.right - RING_REACH - letter.x,
    letter.y - RING_REACH - LETTER_FIELD.top,
    LETTER_FIELD.bottom - RING_REACH - letter.y,
    ...others.map((center) => {
      return getDistance(center) - PLACE_RADIUS - RING_REACH;
    }),
    ...taken.map((other) => {
      return getDistance(other) - RING_REACH * 2;
    }),
    ...slots.map((marker) => {
      return _getRoomToMarker({ letter, marker }) * 2;
    }),
    Math.max(-PASSING_COST, passing * 2),
  );
}

/**
 * Finds a spot beside each place for its letter, away from the markers, from
 * the way the carried one goes and from the other places.
 */
export function getMapLetterPoints({
  centers,
  slots,
  carryPath,
}: Options): readonly StagePoint[] {
  return centers.reduce<readonly StagePoint[]>((taken, center, index) => {
    const others = centers.filter((other) => {
      return other !== center;
    });
    const spots = LETTER_OFFSETS.map((offset, order) => {
      const letter = { x: center.x + offset.x, y: center.y + offset.y };
      const room = _getRoom({ letter, others, taken, slots, carryPath });
      return { letter, score: room - order * ORDER_COST };
    });
    const best = spots.reduce((found, spot) => {
      return spot.score > found.score ? spot : found;
    });
    return [...taken, best.letter];
  }, []);
}
