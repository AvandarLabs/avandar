import { getStagePoint, type ConvoyPoint } from "../convoyPathHelpers";
import { findSpot, getAreaAt, type Area } from "./mapAreaHelpers";

/** Where the closure stands on its stretch, and its share of its usual size. */
export type ClosurePlace = ConvoyPoint & { size: number };

const CLOSURE = { left: -32, top: -28, right: 32, bottom: 28 };
/** Every size a closure may have, the usual one first. */
const CLOSURE_SIZES = [1, 0.85, 0.7, 0.55];

/** The area of a closure around its place, at a share of its usual size. */
function _getAreaOfSize(size: number): Area {
  const { left, top, right, bottom } = CLOSURE;
  return {
    left: left * size,
    top: top * size,
    right: right * size,
    bottom: bottom * size,
  };
}

/** Every spot on a stretch around its middle, the nearest ones first. */
function _getSpotsOnStretch({
  start,
  end,
}: Readonly<{ start: ConvoyPoint; end: ConvoyPoint }>): ConvoyPoint[] {
  const [x, y] = [end.x - start.x, end.y - start.y];
  const length = Math.hypot(x, y);
  return Array.from({ length: Math.floor(length / 2) + 1 }, (_, step) => {
    return step === 0 ? [0] : [-step / length, step / length];
  })
    .flat()
    .map((share) => {
      return { x: share * x, y: share * y };
    });
}

/** Finds a closure of one size the first spot on its stretch that is free. */
function _findPlace({
  size,
  ...room
}: Readonly<{
  size: number;
  spots: readonly ConvoyPoint[];
  place: ConvoyPoint;
  taken: readonly Area[];
}>): ClosurePlace | undefined {
  const spot = findSpot({
    ...room,
    area: _getAreaOfSize(size),
    // It belongs on its own road.
    isOffRoads: () => {
      return true;
    },
  });
  return spot && { ...spot, size };
}

/**
 * Puts the closure in the middle of its stretch. If the vehicle waits or parks
 * on it there, it moves along the stretch to the nearest free spot, as large as
 * the room allows and where possible off the vehicle's whole way. A stretch
 * without any such spot keeps it clear of the parked vehicle alone, and one
 * without even that has it in its middle. Read by `getLandmarkPlaces`.
 */
export function getClosurePlace({
  stretch: [start, end],
  stops,
  passed,
}: Readonly<{
  /** The ends of the closed stretch, as authored. */
  stretch: readonly ConvoyPoint[];
  /** Where the vehicle stands still, in the order of its journey. */
  stops: readonly Area[];
  passed: readonly Area[];
}>): ClosurePlace {
  const place = getStagePoint({
    x: (start.x + end.x) / 2,
    y: (start.y + end.y) / 2,
  });
  const spots = _getSpotsOnStretch({
    start: getStagePoint(start),
    end: getStagePoint(end),
  });
  const choices = [
    { size: 1, spots: spots.slice(0, 1), taken: stops },
    ...CLOSURE_SIZES.flatMap((size) => {
      return [
        { size, spots, taken: [...stops, ...passed] },
        { size, spots, taken: stops },
      ];
    }),
    // The vehicle stays longest where it parks, which is its last stop.
    ...CLOSURE_SIZES.map((size) => {
      return { size, spots, taken: stops.slice(-1) };
    }),
  ];
  return (
    choices.reduce<ClosurePlace | undefined>((found, choice) => {
      return found ?? _findPlace({ ...choice, place });
    }, undefined) ?? { ...place, size: 1 }
  );
}

/** The area a closure takes up. */
export function getClosureArea(closure: ClosurePlace): Area {
  return getAreaAt({ place: closure, area: _getAreaOfSize(closure.size) });
}
