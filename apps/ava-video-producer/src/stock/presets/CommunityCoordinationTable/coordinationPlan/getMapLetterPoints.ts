import { valNotEq } from "@avandar/utils";
import {
  LETTER_RADIUS,
  MARKER_REACH,
  PLACE_RADIUS,
  ROD_TIP_RADIUS,
  TABLE,
} from "./coordinationPlan.constants";
import { getRodFromMarker } from "./getRodFromMarker";
import type { RodGrip, StagePoint } from "./coordinationPlan.types";
import type { HeldRod } from "./getRodFromMarker";

type Options = {
  /** The centers of all places, in authored order. */
  centers: readonly StagePoint[];

  /** Every spot where a marker stands before or after the move. */
  slots: readonly StagePoint[];

  /** The way the carried marker goes. */
  carryPath: readonly StagePoint[];

  /** How the handler's rod holds it on that way. */
  grip: RodGrip;
};

/** What one letter is placed beside. */
type Surroundings = Omit<Options, "centers" | "grip"> & {
  letter: StagePoint;

  /** The rod on every step of the way. */
  rods: readonly HeldRod[];
  others: readonly StagePoint[];
  taken: readonly StagePoint[];
};

/** The sides of a place a letter may stand on, the preferred ones first. */
const LETTER_ANGLES = [
  0, 180, 270, 90, 315, 45, 225, 135, 330, 30, 210, 150, 300, 60, 240, 120,
] as const;

/** How far from its place's center a letter may stand, the nearest first. */
const LETTER_DISTANCES = [28, 32, 37] as const;

/** Every spot a letter may take around its place, the preferred ones first. */
const LETTER_OFFSETS: ReadonlyArray<Readonly<StagePoint>> =
  LETTER_DISTANCES.flatMap((distance) => {
    return LETTER_ANGLES.map((angle) => {
      const radians = (angle * Math.PI) / 180;
      return {
        x: Math.round(Math.cos(radians) * distance),
        y: Math.round(Math.sin(radians) * distance),
      };
    });
  });

/** The radius of a letter's ring with its outline. */
const RING_REACH = LETTER_RADIUS + 0.5;

/** How much room makes a spot as good as any other. */
const ENOUGH_ROOM = 3;

/** What it counts as, at the most, that the carried marker passes a letter. */
const PASSING_COST = 1;

/** The same for the rod, which passes behind the letters. */
const ROD_COST = 0.5;

/** How much more it counts that two letters touch than that a marker passes. */
const LETTER_WEIGHT = 6;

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

/** Measures how far a letter is from a straight stretch of the rod. */
function _getDistanceToLine({
  letter,
  from,
  to,
}: Readonly<Record<"letter" | "from" | "to", StagePoint>>): number {
  const [x, y] = [to.x - from.x, to.y - from.y];
  const along = (letter.x - from.x) * x + (letter.y - from.y) * y;
  const share = Math.min(1, Math.max(0, along / (x ** 2 + y ** 2 || 1)));
  return Math.hypot(
    letter.x - from.x - x * share,
    letter.y - from.y - y * share,
  );
}

/** Measures the least room between a letter's ring and the passing rod. */
function _getRoomToRods({
  letter,
  rods,
}: Pick<Surroundings, "letter" | "rods">): number {
  const distances = rods.map(({ hand, bend, contact }) => {
    return Math.min(
      _getDistanceToLine({ letter, from: hand, to: bend }),
      _getDistanceToLine({ letter, from: bend, to: contact }),
    );
  });
  return Math.min(...distances) - RING_REACH - ROD_TIP_RADIUS;
}

/** Measures the least room a letter has on one spot. */
function _getRoom({
  letter,
  others,
  taken,
  slots,
  carryPath,
  rods,
}: Readonly<Surroundings>): number {
  const getDistance = (point: Readonly<StagePoint>) => {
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
      return (getDistance(other) - RING_REACH * 2) * LETTER_WEIGHT;
    }),
    ...slots.map((marker) => {
      return _getRoomToMarker({ letter, marker }) * 2;
    }),
    Math.max(-PASSING_COST, passing * 2),
    Math.max(-ROD_COST, _getRoomToRods({ letter, rods })),
  );
}

/**
 * Finds a spot beside each place for its letter, away from the markers, from
 * the way the carried one goes with its rod, and from the other places.
 */
export function getMapLetterPoints({
  centers,
  slots,
  carryPath,
  grip,
}: Readonly<Options>): readonly StagePoint[] {
  const rods = carryPath.map((marker) => {
    return getRodFromMarker({ marker, grip });
  });
  return centers.reduce<readonly StagePoint[]>((taken, center, index) => {
    const others = centers.filter(valNotEq(center));
    const spots = LETTER_OFFSETS.map((offset, order) => {
      const letter = { x: center.x + offset.x, y: center.y + offset.y };
      const room = _getRoom({
        letter,
        others,
        taken,
        slots,
        carryPath,
        rods,
      });
      return { letter, score: room - order * ORDER_COST };
    });
    const best = spots.reduce((found, spot) => {
      return spot.score > found.score ? spot : found;
    });
    return [...taken, best.letter];
  }, []);
}
