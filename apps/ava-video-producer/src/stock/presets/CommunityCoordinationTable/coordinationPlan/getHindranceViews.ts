import {
  getBendObstacles,
  getFootObstacles,
  getMarkerObstacles,
  getRodObstacles,
  getRodPlaceObstacles,
} from "./carryObstacleHelpers";
import type { Obstacle, RodGrip, StagePoint } from "./coordinationPlan.types";

type Options = {
  /** The centers of the markers that stay where they are. */
  standing: readonly StagePoint[];

  /** The centers of all places. */
  places: readonly StagePoint[];
};

/** An area the marker may cross, and what each unit inside it costs. */
export type Nuisance = { obstacle: Obstacle; cost: number };

/** What a rod has to keep clear of, and what it only avoids. */
export type Hindrances = {
  obstacles: readonly Obstacle[];
  nuisances: readonly Nuisance[];

  /** What it keeps clear of as well while it reaches out to a marker. */
  endObstacles: readonly Obstacle[];
};

/** Finds what is in the way of a marker that is held in a certain way. */
export type GetHindrances = (grip: Readonly<RodGrip>) => Hindrances;

/** What each unit costs along which the rod is behind a standing marker. */
const BEHIND_COST = 12;

/** What each unit costs along which the rod crosses the outline of a place. */
const CROSSING_COST = 3;

/** Makes nuisances of obstacles that a rod may cross after all. */
function _getNuisances({
  obstacles,
  cost,
}: Readonly<{
  obstacles: readonly Obstacle[];
  cost: number;
}>): readonly Nuisance[] {
  return obstacles.map((obstacle) => {
    return { obstacle, cost };
  });
}

/** Lists what is in the way of a rod that may cross nothing. */
function _getClearHindrances({
  standing,
  places,
  grip,
}: Readonly<Options & Readonly<{ grip: RodGrip }>>): Hindrances {
  const extending = { grip, isExtending: true };
  return {
    nuisances: [],
    endObstacles: [
      ...getRodObstacles({ standing, ...extending }),
      ...getRodPlaceObstacles({ places, ...extending }),
    ],
    obstacles: [
      ...getMarkerObstacles(standing),
      ...getBendObstacles(grip),
      ...getFootObstacles(grip),
      ...getRodObstacles({ standing, grip }),
      ...getRodPlaceObstacles({ places, grip }),
    ],
  };
}

/** Lists what is in the way of a rod that may cross the outlines of places. */
function _getCrossingHindrances({
  standing,
  places,
  grip,
}: Readonly<Options & Readonly<{ grip: RodGrip }>>): Hindrances {
  return {
    nuisances: _getNuisances({
      obstacles: getRodPlaceObstacles({ places, grip }),
      cost: CROSSING_COST,
    }),
    endObstacles: getRodObstacles({ standing, grip, isExtending: true }),
    obstacles: [
      ...getMarkerObstacles(standing),
      ...getBendObstacles(grip),
      ...getRodObstacles({ standing, grip }),
    ],
  };
}

/** Lists what is in the way of a rod that may also pass behind markers. */
function _getHiddenHindrances({
  standing,
  places,
  grip,
}: Readonly<Options & Readonly<{ grip: RodGrip }>>): Hindrances {
  return {
    nuisances: [
      ..._getNuisances({
        obstacles: getRodPlaceObstacles({ places, grip }),
        cost: CROSSING_COST,
      }),
      ..._getNuisances({
        obstacles: getRodObstacles({ standing, grip }),
        cost: BEHIND_COST,
      }),
    ],
    endObstacles: [],
    obstacles: [...getMarkerObstacles(standing), ...getBendObstacles(grip)],
  };
}

/**
 * Lists the ways to look at what hinders a rod, the strictest one first. Each
 * later one lets the rod do something that the ones before it forbid.
 */
export function getHindranceViews(
  options: Readonly<Options>,
): readonly GetHindrances[] {
  return [
    (grip) => {
      return _getClearHindrances({ ...options, grip });
    },
    (grip) => {
      const crossing = _getCrossingHindrances({ ...options, grip });
      return {
        ...crossing,
        obstacles: [...crossing.obstacles, ...getFootObstacles(grip)],
      };
    },
    // The hand stops where the handler can stand no further, and the rod tilts.
    (grip) => {
      return _getCrossingHindrances({ ...options, grip });
    },
    (grip) => {
      return _getHiddenHindrances({ ...options, grip });
    },
  ];
}
