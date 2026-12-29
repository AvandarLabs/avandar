import { MAP } from "../clusterPlaces.constants";
import { BRACKET_PAD, getEdges } from "./bracketBoxHelpers";
import {
  getDistanceToSegment,
  getPointDistance,
  isCrossing,
} from "./segmentDistanceHelpers";
import type { Point } from "../../../graphics-common/graphicCommon.types";

/** The pin of one case. */
export type PinPlace = {
  /** Where the case was recorded. */
  place: Point;
  /** The middle of its pin. */
  pin: Point;
  /** Whether the pin stands beside its place and is tied to it by a line. */
  isTied: boolean;
};

/** Pins stand on their own places as long as those are this far apart. */
export const LEAST_APART = 25;
/** From a pin that had to move to any other pin. */
const PIN_ROOM = 27;
/** From a pin that had to move to the place of another case. */
const PLACE_ROOM = 17;
/** From the line of a pin to any other pin. */
const TIE_ROOM = 13;
/** From the bracket to the pin of a case that it does not hold. */
const BRACKET_ROOM = 20;
/** How much further from its place a pin is tried each time. */
const RADIUS_STEP = 8;
/** The distances that are tried. The last ones reach across the map. */
const NUM_RADII = 27;
/** Up, for places that lie on each other. */
const FIRST_DIRECTION = -90;

function _isOnMap({ x, y }: Point): boolean {
  const { margin } = MAP;
  return (
    x >= MAP.x + margin - 1e-6 &&
    x <= MAP.x + MAP.width - margin + 1e-6 &&
    y >= MAP.y + margin - 1e-6 &&
    y <= MAP.y + MAP.height - margin + 1e-6
  );
}

/** Away from the middle of the places around it, in degrees. */
function _getDirection({
  place,
  places,
}: Readonly<{ place: Point; places: readonly Point[] }>): number {
  const near = places.filter((other) => {
    return getPointDistance(place, other) < LEAST_APART;
  });
  const { left, right, top, bottom } = getEdges(near);
  const [dx, dy] = [place.x - (left + right) / 2, place.y - (top + bottom) / 2];
  return Math.hypot(dx, dy) < 1
    ? FIRST_DIRECTION
    : (Math.atan2(dy, dx) * 180) / Math.PI;
}

/** Where pins are tried around the place of their case. */
export type PinSearchGrid = {
  /** The nearest distance from the place. */
  radius: number;
  /** From one direction to the next, in degrees. */
  turn: number;
  /** How far a pin may go to stand outside the bracket. */
  longestWayOut: number;
};

/** Points around a place, the nearest first, and in the best direction. */
function _getCandidates({
  place,
  direction,
  grid: { radius, turn },
}: Readonly<{
  place: Point;
  direction: number;
  grid: PinSearchGrid;
}>): Point[] {
  const turns = Array.from({ length: 360 / turn }, (_, step) => {
    return Math.ceil(step / 2) * turn * (step % 2 === 0 ? 1 : -1);
  });
  return Array.from({ length: NUM_RADII }, (_, step) => {
    return radius + step * RADIUS_STEP;
  })
    .flatMap((away) => {
      return turns.map((offset) => {
        const angle = ((direction + offset) * Math.PI) / 180;
        return {
          x: place.x + away * Math.cos(angle),
          y: place.y + away * Math.sin(angle),
        };
      });
    })
    .filter(_isOnMap);
}

type Search = {
  /** Where the case was recorded. */
  place: Point;
  /** Where all cases were recorded. */
  places: readonly Point[];
  /** The pins that stand already. */
  settled: readonly PinPlace[];
  /** The middles of the pins that the bracket holds, for all other cases. */
  held: readonly Point[];
  grid: PinSearchGrid;
};

/** A place for a pin. */
export type FoundPinPlace = {
  pin: Point;
  /** How many rules it does not keep, besides the one about the bracket. */
  numBroken: number;
  /** Whether the bracket leaves it free, or holds its case. */
  isFree: boolean;
};

/** Whether the line of a pin and all lines that stand leave each other free. */
function _leavesTies({
  pin,
  search: { place, settled },
}: Readonly<{ pin: Point; search: Search }>): boolean {
  return settled.every((other) => {
    const tie = [other.place, other.pin] as const;
    return (
      getDistanceToSegment({ point: other.pin, segment: [place, pin] }) >=
        TIE_ROOM &&
      (!other.isTied ||
        (getDistanceToSegment({ point: pin, segment: tie }) >= TIE_ROOM &&
          !isCrossing(tie, [place, pin])))
    );
  });
}

/** Whether a pin stands outside the bracket around the pins it holds. */
export function isOutsideBracket({
  pin: { x, y },
  held,
}: Readonly<{ pin: Point; held: readonly Point[] }>): boolean {
  const { left, right, top, bottom } = getEdges(held);
  const room = BRACKET_PAD + BRACKET_ROOM;
  return (
    held.length === 0 ||
    x < left - room ||
    x > right + room ||
    y < top - room ||
    y > bottom + room
  );
}

/** What a pin leaves free, from the best place to the last resort. */
function _getRules(search: Readonly<Search>): Array<(pin: Point) => boolean> {
  const { place, places, settled, held, grid } = search;
  const rules = [
    (pin: Point): boolean => {
      return settled.every((other) => {
        return getPointDistance(pin, other.pin) >= PIN_ROOM;
      });
    },
    (pin: Point): boolean => {
      return places.every((other) => {
        return getPointDistance(pin, other) >= PLACE_ROOM;
      });
    },
    (pin: Point): boolean => {
      return _leavesTies({ pin, search });
    },
    (pin: Point): boolean => {
      return (
        isOutsideBracket({ pin, held }) &&
        (held.length === 0 ||
          getPointDistance(place, pin) <= grid.longestWayOut)
      );
    },
  ];
  return rules.map((_rule, numDropped) => {
    const kept = rules.slice(0, rules.length - numDropped);
    return (pin) => {
      return kept.every((isKept) => {
        return isKept(pin);
      });
    };
  });
}

/** The nearest free place for a pin beside the place of its case. */
export function findPinPlace(search: Readonly<Search>): FoundPinPlace {
  const { place, grid } = search;
  const direction = _getDirection(search);
  const candidates = _getCandidates({ place, direction, grid });
  const rules = _getRules(search);
  return (
    rules.reduce<FoundPinPlace | undefined>((found, isKept, numDropped) => {
      const pin = found ? undefined : candidates.find(isKept);
      return pin
        ? {
            pin,
            numBroken: Math.max(0, numDropped - 1),
            isFree: numDropped === 0,
          }
        : found;
    }, undefined) ?? { pin: place, numBroken: rules.length, isFree: false }
  );
}
