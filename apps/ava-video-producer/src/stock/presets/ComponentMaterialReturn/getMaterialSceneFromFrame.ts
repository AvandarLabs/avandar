import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { BENCH } from "./getMaterialBoardFromInput";
import { MATERIAL_CUES } from "./materialCues.constants";
import type {
  MaterialBoard,
  MaterialPlace,
  Point,
} from "./getMaterialBoardFromInput";
import type { MaterialMove } from "./getMaterialMovesFromInput";

/** Every part and the operator's hand on one frame. */
export type MaterialScene = {
  /** The upper left corner of each part. */
  parts: Point[];
  hand: Point;
  /** The part that is handled, or was last. */
  activePart: number;
  isHolding: boolean;
};

type Leg = { from: number; to: number; route: readonly Point[] };

/** Where the operator's hand hangs while it has nothing to do. */
const RESTING_HAND_Y = 132.75;
/** The most frames the operator takes to step back after the last part. */
const RETREAT = 10;

function _getLength([from, to]: readonly Point[]): number {
  return Math.hypot(to.x - from.x, to.y - from.y);
}

/** The point at a share of a route's length. */
function _getPointOnRoute({
  route,
  progress,
}: Readonly<{ route: readonly Point[]; progress: number }>): Point {
  const lengths = route.slice(1).map((point, index) => {
    return _getLength([route[index], point]);
  });
  const total = lengths.reduce((sum, length) => {
    return sum + length;
  }, 0);
  const { point } = lengths.reduce<{ left: number; point: Point }>(
    ({ left, point: reached }, length, index) => {
      const [from, to] = [route[index], route[index + 1]];
      const share = length > 0 ? Math.min(1, left / length) : 1;
      return left > 0
        ? {
            left: left - length,
            point: {
              x: from.x + (to.x - from.x) * share,
              y: from.y + (to.y - from.y) * share,
            },
          }
        : { left, point: reached };
    },
    { left: progress * total, point: route[0] },
  );
  return progress >= 1 ? route[route.length - 1] : point;
}

/** Up to the lane, along it, and down again. */
function _getRouteOverBench([from, to]: readonly Point[]): Point[] {
  return [from, { x: from.x, y: BENCH.lane }, { x: to.x, y: BENCH.lane }, to];
}

/** Where something is that travels the legs of a trip one after another. */
function _getPointOnTrip({
  frame,
  legs,
  easing,
}: Readonly<{
  frame: number;
  legs: readonly Leg[];
  easing: (progress: number) => number;
}>): Point {
  const leg =
    legs
      .filter(({ from }) => {
        return frame > from;
      })
      .at(-1) ?? legs[0];
  const { from, to, route } = leg;
  const progress = getSteadyProgress({ frame, from, to, easing });
  return _getPointOnRoute({ route, progress });
}

/** The way of one part: up, through the cradle if it is repaired, and down. */
function _getPartLegs({
  board: { part, middles },
  move: { grip, lift, rest, land },
  place: { source, target },
}: Readonly<{
  board: MaterialBoard;
  move: MaterialMove;
  place: MaterialPlace;
}>): Leg[] {
  const lifted = { x: source.x, y: BENCH.lane };
  const cradle = {
    x: middles.cradle - part.width / 2,
    y: BENCH.lane + BENCH.cradleDrop,
  };
  const start = { from: grip, to: lift, route: [source, lifted] };
  return rest
    ? [
        start,
        {
          from: lift,
          to: rest.from,
          route: _getRouteOverBench([lifted, cradle]),
        },
        {
          from: rest.to,
          to: land,
          route: _getRouteOverBench([cradle, target]),
        },
      ]
    : [
        start,
        { from: lift, to: land, route: _getRouteOverBench([lifted, target]) },
      ];
}

/** The ways of the empty hand: to each part from the one before, and back. */
function _getHandLegs({
  board,
  moves,
  places,
}: Readonly<{
  board: MaterialBoard;
  moves: readonly MaterialMove[];
  places: readonly MaterialPlace[];
}>): Leg[] {
  const getGrip = ({ x, y }: Point): Point => {
    return { x: x + board.part.width / 2, y };
  };
  const resting = { x: board.middles.cradle, y: RESTING_HAND_Y };
  const last = moves[moves.length - 1];
  return [
    ...moves.map(({ grip }, index) => {
      return {
        from: index > 0 ? moves[index - 1].release : MATERIAL_CUES.approach,
        to: grip,
        route: _getRouteOverBench([
          index > 0 ? getGrip(places[index - 1].target) : resting,
          getGrip(places[index].source),
        ]),
      };
    }),
    {
      from: last.release,
      to: Math.min(MATERIAL_CUES.close, last.release + RETREAT),
      route: _getRouteOverBench([
        getGrip(places[places.length - 1].target),
        resting,
      ]),
    },
  ];
}

type GetMaterialSceneFromFrameOptions = {
  frame: number;
  board: MaterialBoard;
  moves: readonly MaterialMove[];
  places: readonly MaterialPlace[];
  /** The theme's curve, followed only where it makes headway. */
  easing: (progress: number) => number;
};

/**
 * Where every part and the hand are on one frame. Both read the same moves, so
 * a part never leaves the hand that carries it.
 */
export function getMaterialSceneFromFrame({
  frame,
  board,
  moves,
  places,
  easing,
}: Readonly<GetMaterialSceneFromFrameOptions>): MaterialScene {
  const parts = moves.map((move, index) => {
    const legs = _getPartLegs({ board, move, place: places[index] });
    return _getPointOnTrip({ frame, legs, easing });
  });
  const numGripped = moves.filter(({ grip }) => {
    return frame >= grip;
  }).length;
  const activePart = Math.max(0, numGripped - 1);
  const { grip, release } = moves[activePart];
  const isHolding = frame >= grip && frame <= release;
  const held = parts[activePart];
  return {
    parts,
    activePart,
    isHolding,
    hand: isHolding
      ? { x: held.x + board.part.width / 2, y: held.y }
      : _getPointOnTrip({
          frame,
          legs: _getHandLegs({ board, moves, places }),
          easing,
        }),
  };
}
