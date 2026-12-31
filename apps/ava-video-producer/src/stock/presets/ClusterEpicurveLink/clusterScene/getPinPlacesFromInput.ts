import { prop } from "@avandar/utils";
import { MAP } from "../clusterPlaces.constants";
import {
  findPinPlace,
  isOutsideBracket,
  LEAST_APART,
  type PinPlace,
  type PinSearchGrid,
} from "./pinPlaceHelpers";
import { getPointDistance } from "./segmentDistanceHelpers";
import type { Point } from "../../../graphics-common/graphicCommon.types";
import type { Input } from "../ClusterEpicurveLink.schema";

/**
 * Where the pins of a crowd are tried. The next one is only used when pins
 * have no room in the one before it, as for many cases in a corner of the map.
 */
const [USUAL_GRID, ...WIDER_GRIDS]: ReadonlyArray<Readonly<PinSearchGrid>> = [
  { radius: 28, turn: 15, longestWayOut: 110 },
  { radius: 44, turn: 15, longestWayOut: 110 },
  { radius: 60, turn: 7.5, longestWayOut: 110 },
  { radius: 84, turn: 7.5, longestWayOut: 110 },
  { radius: 108, turn: 7.5, longestWayOut: 110 },
];
/** Where a pin is tried that would only have to move because of the bracket. */
const WAY_OUT_GRID: Readonly<PinSearchGrid> = {
  radius: 28,
  turn: 15,
  longestWayOut: 80,
};

/** A place on the map in canvas units. */
function _getPlace({ x, y }: Readonly<Point>): Point {
  const { margin } = MAP;
  return {
    x: MAP.x + margin + (x / 100) * (MAP.width - 2 * margin),
    y: MAP.y + margin + (y / 100) * (MAP.height - 2 * margin),
  };
}

/** Whether a pin would cover another one if both stood on their places. */
function _isCrowded({
  places,
  index,
}: Readonly<{ places: readonly Point[]; index: number }>): boolean {
  return places.some((other, otherIndex) => {
    return (
      index !== otherIndex &&
      getPointDistance(places[index], other) < LEAST_APART
    );
  });
}

type Pin = PinPlace & {
  /** Whether its case is investigated. */
  isHeld: boolean;
  /** Whether it stands already. */
  isSettled: boolean;
};

/** What the bracket has to hold of the pins that stand already. */
function _getHeldPoints(pins: readonly Pin[]): Point[] {
  return pins.flatMap(({ place, pin, isHeld, isSettled }) => {
    return isHeld && isSettled ? [place, pin] : [];
  });
}

/** The nearest free place for one of the pins. */
function _findPlace({
  pins,
  own,
  grid,
}: Readonly<{
  pins: readonly Pin[];
  own: Pin;
  grid: PinSearchGrid;
}>): ReturnType<typeof findPinPlace> {
  return findPinPlace({
    place: own.place,
    places: pins.map(prop("place")),
    settled: pins.filter((other) => {
      return other.isSettled && other !== own;
    }),
    held: own.isHeld ? [] : _getHeldPoints(pins),
    grid,
  });
}

/** The pins with one of them on another place. */
function _putPin({
  pins,
  own,
  pin,
}: Readonly<{ pins: readonly Pin[]; own: Pin; pin: Point }>): Pin[] {
  return pins.map((other) => {
    return other === own
      ? { ...own, pin, isTied: true, isSettled: true }
      : other;
  });
}

type Crowd = { pins: readonly Pin[]; numBroken: number };

/** Puts the pins of a crowd around their places, one after the other. */
function _settleCrowd({
  pins: start,
  grid,
}: Readonly<{ pins: readonly Pin[]; grid: PinSearchGrid }>): Crowd {
  const indexes = start.flatMap(({ isSettled }, index) => {
    return isSettled ? [] : [index];
  });
  // The investigated cases go first, so the others can keep out of the bracket.
  const order = [true, false].flatMap((isHeld) => {
    return indexes.filter((index) => {
      return start[index].isHeld === isHeld;
    });
  });
  return order.reduce<Crowd>(
    ({ pins, numBroken }, index) => {
      const own = pins[index];
      const found = _findPlace({ pins, own, grid });
      return {
        pins: _putPin({ pins, own, pin: found.pin }),
        numBroken: numBroken + found.numBroken,
      };
    },
    { pins: start, numBroken: 0 },
  );
}

/**
 * Puts pins that are not investigated outside the bracket, where a free place
 * is near. One that lies deep between investigated cases stays among them.
 */
function _clearBracket(start: readonly Pin[]): readonly Pin[] {
  return start.reduce((pins, { isHeld }, index) => {
    const own = pins[index];
    const isClear =
      isHeld ||
      own.isTied ||
      isOutsideBracket({ pin: own.pin, held: _getHeldPoints(pins) });
    if (isClear) {
      return pins;
    }
    const { pin, isFree } = _findPlace({ pins, own, grid: WAY_OUT_GRID });
    return isFree ? _putPin({ pins, own, pin }) : pins;
  }, start);
}

/**
 * The pin of each case, in the order of the cases. A pin stands on the place
 * its case was recorded in. Where pins would cover each other, or stand in the
 * bracket of a group they do not belong to, they stand beside their places and
 * are tied to them.
 */
export function getPinPlacesFromInput({
  cases,
  investigationCaseIds,
}: Readonly<Pick<Input, "cases" | "investigationCaseIds">>): PinPlace[] {
  const places = cases.map(_getPlace);
  const start = cases.map(({ id }, index) => {
    const place = places[index];
    return {
      ...{ place, pin: place, isTied: false },
      isHeld: investigationCaseIds.includes(id),
      isSettled: !_isCrowded({ places, index }),
    };
  });
  const crowd = WIDER_GRIDS.reduce(
    (best, grid) => {
      const wider =
        best.numBroken > 0 ? _settleCrowd({ pins: start, grid }) : best;
      return wider.numBroken < best.numBroken ? wider : best;
    },
    _settleCrowd({ pins: start, grid: USUAL_GRID }),
  );
  return _clearBracket(crowd.pins).map(({ place, pin, isTied }) => {
    return { place, pin, isTied };
  });
}
