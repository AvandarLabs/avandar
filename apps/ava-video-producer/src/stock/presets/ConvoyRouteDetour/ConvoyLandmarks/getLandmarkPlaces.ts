import { prop } from "@avandar/utils";
import { getStagePoint } from "../getConvoyPath";
import { getConvoyRouteFromRole } from "../getConvoyRouteFromRole";
import { getConvoyWays } from "../getConvoyWays";
import { CONVOY_VEHICLE, getPosedPoint } from "../getPosedPoint";
import type { Input } from "../ConvoyRouteDetour.schema";
import type { ConvoyPath, ConvoyPoint } from "../getConvoyPath";

/** An area of the map that something takes up. */
type Area = { left: number; top: number; right: number; bottom: number };

/** Where the marks beside the three places stand on the stage. */
export type LandmarkPlaces = {
  /** The middle of the first line of each number, in journey order. */
  ordinals: ConvoyPoint[];
  /** Where the gate stands, from which its posts and its arm are drawn. */
  gate: ConvoyPoint;
  /** The center of the person at the gate. */
  keeper: ConvoyPoint;
};

const CLEARANCE = 4;
/** Half a road, half a line and what a hand-drawn one strays, at most. */
const ROAD_REACH = 5.5;
const LINE_REACH = 3.5;
/** The free part of the stage, between the legend and the captions. */
const MAP = { left: 8, top: 150, right: 952, bottom: 488 };

/** Marks around the place they belong to, with their lines. */
const HOUSE = { left: -23, top: -60, right: 23, bottom: -20 };
/** With its arm all the way up. */
const GATE = { left: -29, top: -72, right: 29, bottom: -26 };
const CLOSURE = { left: -32, top: -28, right: 32, bottom: 28 };
const KEEPER = { left: -9, top: -17, right: 9, bottom: 19 };

/**
 * Every place a gate may have beside a destination where the vehicle arrives
 * facing right, the usual one first: on the ground, past the parked vehicle.
 * The far ones are for roads that leave no room near the destination.
 */
const GATE_SPOTS: readonly ConvoyPoint[] = [
  ...[44, 0, 20, 68, 100, -30].flatMap((y) => {
    return [60, 84, 108, 0, -60, -84, -108].map((x) => {
      return { x, y };
    });
  }),
  ...[44, 0, 100, -30, 140, -80, 190, -130, 240, -180].flatMap((y) => {
    return [0, 60, -60, 108, -108, 150, -150, 200, -200, 260, -260].map((x) => {
      return { x, y };
    });
  }),
];

/** Every place a keeper may stand at beside a gate, the usual one first. */
const KEEPER_SPOTS: readonly ConvoyPoint[] = [40, 64, 88, 14, -10].flatMap(
  (rise) => {
    return [42, -42, 62, -62, 82, -82].map((x) => {
      return { x, y: -rise };
    });
  },
);

/**
 * Every place a number may have beside its own, the usual one first. Numbers
 * of one place come to stand side by side, in their order.
 */
const ORDINAL_SPOTS: readonly ConvoyPoint[] = [
  ...[44, 62, 80, 98].flatMap((y) => {
    return [0, 24, 48, -24, -48, 72, -72].map((x) => {
      return { x, y };
    });
  }),
  ...[8, -14, -40, -66, -84].flatMap((y) => {
    return [48, -48, 72, -72, 96, -96].map((x) => {
      return { x, y };
    });
  }),
];

function _getAreaAt({
  place: { x, y },
  area: { left, top, right, bottom },
}: Readonly<{ place: ConvoyPoint; area: Area }>): Area {
  return { left: x + left, top: y + top, right: x + right, bottom: y + bottom };
}

function _isApart({
  first,
  second,
}: Readonly<{ first: Area; second: Area }>): boolean {
  return (
    first.left - second.right >= CLEARANCE ||
    second.left - first.right >= CLEARANCE ||
    first.top - second.bottom >= CLEARANCE ||
    second.top - first.bottom >= CLEARANCE
  );
}

/** Whether a straight road stays out of an area. */
function _isOffRoad({
  area,
  start,
  end,
}: Readonly<{ area: Area; start: ConvoyPoint; end: ConvoyPoint }>): boolean {
  const reach = CLEARANCE + ROAD_REACH;
  // The part of the road, from 0 to 1, that is inside on both axes.
  const [from, to] = (
    [
      [start.x, end.x, area.left - reach, area.right + reach],
      [start.y, end.y, area.top - reach, area.bottom + reach],
    ] as const
  ).reduce<readonly [number, number]>(
    ([first, last], [begin, finish, low, high]) => {
      const length = finish - begin;
      if (length === 0) {
        return begin > low && begin < high ? [first, last] : [1, 0];
      }
      const ends = [(low - begin) / length, (high - begin) / length];
      return [
        Math.max(first, Math.min(...ends)),
        Math.min(last, Math.max(...ends)),
      ];
    },
    [0, 1],
  );
  return from >= to && !(from === to && from > 0 && from < 1);
}

function _getNegative(value: number): number {
  return -value;
}

/** The areas a vehicle passes on one stretch of its way. */
function _getPassedAreas({
  path,
  length,
  vehicle,
}: Readonly<{
  path: ConvoyPath;
  length: number;
  vehicle: Input["vehicle"];
}>): Area[] {
  const steps = Math.ceil(length / 4);
  const { outlines, wheels, axleY, wheelRadius } = CONVOY_VEHICLE;
  return Array.from({ length: steps + 1 }, (_, step) => {
    const distance = steps === 0 ? 0 : (step / steps) * length;
    const { x, y } = path.getPoint(distance);
    const pose = path.getPose(distance);
    const corners = outlines[vehicle].flat().map(([left, top]) => {
      return { ...getPosedPoint({ x: left, y: top, pose }), reach: 0 };
    });
    const rims = wheels.map((wheel) => {
      const center = getPosedPoint({ x: wheel, y: axleY, pose });
      return { ...center, reach: wheelRadius };
    });
    const parts = [...corners, ...rims];
    const xs = parts.map(prop("x"));
    const ys = parts.map(prop("y"));
    const reaches = parts.map(prop("reach"));
    const getMost = (values: readonly number[]) => {
      return (
        LINE_REACH +
        Math.max(
          ...values.map((value, index) => {
            return value + reaches[index];
          }),
        )
      );
    };
    return {
      left: x - getMost(xs.map(_getNegative)),
      top: y - getMost(ys.map(_getNegative)),
      right: x + getMost(xs),
      bottom: y + getMost(ys),
    };
  });
}

/** The same spots for a vehicle that arrives facing left. */
function _getSpotsFromFacing({
  spots,
  facing,
}: Readonly<{ spots: readonly ConvoyPoint[]; facing: number }>): ConvoyPoint[] {
  return spots.map(({ x, y }) => {
    return { x: facing < 0 ? -x : x, y };
  });
}

type FindSpotOptions = {
  spots: readonly ConvoyPoint[];
  place: ConvoyPoint;
  /** What has to have room, around a spot. */
  area: Area;
  taken: readonly Area[];
  isOffRoads: (area: Area) => boolean;
};

/** The first spot with room for an area, if there is one. */
function _findSpot({
  spots,
  place,
  area,
  taken,
  isOffRoads,
}: Readonly<FindSpotOptions>): ConvoyPoint | undefined {
  return spots
    .map(({ x, y }) => {
      return { x: place.x + x, y: place.y + y };
    })
    .find((spot) => {
      const candidate = _getAreaAt({ place: spot, area });
      return (
        candidate.left >= MAP.left &&
        candidate.right <= MAP.right &&
        candidate.top >= MAP.top &&
        candidate.bottom <= MAP.bottom &&
        isOffRoads(candidate) &&
        taken.every((other) => {
          return _isApart({ first: candidate, second: other });
        })
      );
    });
}

/** Everything on the map that is there before the numbers and the keeper. */
function _getMap(input: Input) {
  const roads = input.routes.map(({ points }) => {
    return points.map(getStagePoint);
  });
  const original = getConvoyRouteFromRole({
    input,
    role: "blocked",
  }).points.map(getStagePoint);
  const { segmentIndex } = input.obstruction;
  const [start, end] = original.slice(segmentIndex);
  const { approach, junctionAt, stopAt, detour } = getConvoyWays(input);
  const { vehicle } = input;
  return {
    places: [original[0], original[1], original[original.length - 1]],
    closure: _getAreaAt({
      place: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
      area: CLOSURE,
    }),
    facing: detour.getPose(detour.length).facing,
    passed: [
      ..._getPassedAreas({
        path: approach,
        length: Math.max(junctionAt, stopAt),
        vehicle,
      }),
      ..._getPassedAreas({ path: detour, length: detour.length, vehicle }),
    ],
    isOffRoads: (area: Area) => {
      return roads.every((road) => {
        return road.slice(1).every((to, index) => {
          return _isOffRoad({ area, start: road[index], end: to });
        });
      });
    },
  };
}

/** Stands the gate by the destination and its keeper beside it. */
function _getGatePlaces({
  destination,
  others,
  map: { facing, passed, isOffRoads },
}: Readonly<{
  destination: ConvoyPoint;
  /** What stands on the map already. */
  others: readonly Area[];
  map: ReturnType<typeof _getMap>;
}>): Pick<LandmarkPlaces, "gate" | "keeper"> {
  const gateSpots = _getSpotsFromFacing({ spots: GATE_SPOTS, facing });
  const gate = _findSpot({
    spots: gateSpots,
    place: destination,
    area: GATE,
    taken: [...others, ...passed],
    isOffRoads,
  }) ?? {
    x: destination.x + gateSpots[0].x,
    y: destination.y + gateSpots[0].y,
  };
  const keeperSpots = _getSpotsFromFacing({ spots: KEEPER_SPOTS, facing });
  const keeper = _findSpot({
    spots: keeperSpots,
    place: gate,
    area: KEEPER,
    taken: [...others, _getAreaAt({ place: gate, area: GATE }), ...passed],
    isOffRoads,
  }) ?? { x: gate.x + keeperSpots[0].x, y: gate.y + keeperSpots[0].y };
  return { gate, keeper };
}

/**
 * Gives the gate, its keeper and the three numbers their places. Each takes its
 * usual spot if it is free there, and otherwise the first free one near it:
 * off both roads, off all other marks and out of the vehicle's way. On roads
 * that leave no such spot a number may stand where the vehicle passes. Read
 * by `ConvoyLandmarks`.
 */
export function getLandmarkPlaces({
  input,
  fontSize,
}: Readonly<{
  input: Input;
  /** The size of the numbers. */
  fontSize: number;
}>): LandmarkPlaces {
  const map = _getMap(input);
  const { places, closure, passed, isOffRoads } = map;
  const [depot, , destination] = places;
  const others = [closure, _getAreaAt({ place: depot, area: HOUSE })];
  const { gate, keeper } = _getGatePlaces({ destination, others, map });
  const digit = {
    left: -0.32 * fontSize,
    top: -0.8 * fontSize,
    right: 0.32 * fontSize,
    bottom: 0.04 * fontSize,
  };
  const ordinals = places.reduce<ConvoyPoint[]>((placed, place) => {
    const taken = [
      ...others,
      _getAreaAt({ place: gate, area: GATE }),
      _getAreaAt({ place: keeper, area: KEEPER }),
      ...placed.map((other) => {
        return _getAreaAt({ place: other, area: digit });
      }),
    ];
    const room = { spots: ORDINAL_SPOTS, place, area: digit, isOffRoads };
    const spot = _findSpot({ ...room, taken: [...taken, ...passed] }) ??
      _findSpot({ ...room, taken }) ?? {
        x: place.x + ORDINAL_SPOTS[0].x,
        y: place.y + ORDINAL_SPOTS[0].y,
      };
    return [...placed, spot];
  }, []);
  return { ordinals, gate, keeper };
}
