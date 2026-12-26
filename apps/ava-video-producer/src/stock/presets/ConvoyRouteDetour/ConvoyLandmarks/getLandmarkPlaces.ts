import { getStagePoint } from "../convoyPathHelpers";
import { getConvoyRouteFromRole } from "../getConvoyRouteFromRole";
import {
  getClosureArea,
  getClosurePlace,
  type ClosurePlace,
} from "./closurePlaceHelpers";
import { getVehicleAreas } from "./getVehicleAreas";
import { findSpot, getAreaAt, isOffRoad, type Area } from "./mapAreaHelpers";
import type { ConvoyPoint } from "../convoyPathHelpers";
import type { Input } from "../ConvoyRouteDetour.schema";

/** Where the marks on the map stand on the stage. */
export type LandmarkPlaces = {
  closure: ClosurePlace;
  /** The middle of the first line of each number, in journey order. */
  ordinals: ConvoyPoint[];
  /** Where the gate stands, from which its posts and its arm are drawn. */
  gate: ConvoyPoint;
  /** The center of the person at the gate. */
  keeper: ConvoyPoint;
};

/** Marks around the place they belong to, with their lines. */
const HOUSE = { left: -23, top: -60, right: 23, bottom: -20 };
/** With its arm all the way up. */
const GATE = { left: -29, top: -72, right: 29, bottom: -26 };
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

/** The same spots for a vehicle that arrives facing left. */
function _getSpotsFromFacing({
  spots,
  facing,
}: Readonly<{ spots: readonly ConvoyPoint[]; facing: number }>): ConvoyPoint[] {
  return spots.map(({ x, y }) => {
    return { x: facing < 0 ? -x : x, y };
  });
}

/** Everything on the map that is there before the numbers and the gate. */
function _getMap(input: Input) {
  const roads = input.routes.map(({ points }) => {
    return points.map(getStagePoint);
  });
  const { points } = getConvoyRouteFromRole({ input, role: "blocked" });
  const { segmentIndex } = input.obstruction;
  const { facing, stops, passed } = getVehicleAreas(input);
  return {
    places: [points[0], points[1], points[points.length - 1]].map(
      getStagePoint,
    ),
    closure: getClosurePlace({
      stretch: points.slice(segmentIndex, segmentIndex + 2),
      stops,
      passed,
    }),
    facing,
    passed,
    isOffRoads: (area: Area) => {
      return roads.every((road) => {
        return road.slice(1).every((to, index) => {
          return isOffRoad({ area, start: road[index], end: to });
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
  const gate = findSpot({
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
  const keeper = findSpot({
    spots: keeperSpots,
    place: gate,
    area: KEEPER,
    taken: [...others, getAreaAt({ place: gate, area: GATE }), ...passed],
    isOffRoads,
  }) ?? { x: gate.x + keeperSpots[0].x, y: gate.y + keeperSpots[0].y };
  return { gate, keeper };
}

/**
 * Gives the closure, the gate, its keeper and the three numbers their places.
 * The closure stays on its own stretch. Each of the others takes its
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
  const others = [
    getClosureArea(closure),
    getAreaAt({ place: depot, area: HOUSE }),
  ];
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
      getAreaAt({ place: gate, area: GATE }),
      getAreaAt({ place: keeper, area: KEEPER }),
      ...placed.map((other) => {
        return getAreaAt({ place: other, area: digit });
      }),
    ];
    const room = { spots: ORDINAL_SPOTS, place, area: digit, isOffRoads };
    const spot = findSpot({ ...room, taken: [...taken, ...passed] }) ??
      findSpot({ ...room, taken }) ?? {
        x: place.x + ORDINAL_SPOTS[0].x,
        y: place.y + ORDINAL_SPOTS[0].y,
      };
    return [...placed, spot];
  }, []);
  return { closure, ordinals, gate, keeper };
}
