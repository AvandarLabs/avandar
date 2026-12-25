import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { BENCH } from "./getMaterialBoardFromInput";
import { getPointOnRoute } from "./getPointOnRoute";
import { getCarriedRoute, getEmptyRoute } from "./getRoutesOverBench";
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

/**
 * The pace of the empty hand, in every theme. It often has a few frames for
 * the length of the bench, and a curve that rushes in its middle would show
 * the operator on one side and then on the other.
 */
function _keepPace(progress: number): number {
  return progress;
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
  return getPointOnRoute({ route, progress });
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
          route: getCarriedRoute([lifted, cradle]),
        },
        {
          from: rest.to,
          to: land,
          route: getCarriedRoute([cradle, target]),
        },
      ]
    : [
        start,
        { from: lift, to: land, route: getCarriedRoute([lifted, target]) },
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
        route: getEmptyRoute([
          index > 0 ? getGrip(places[index - 1].target) : resting,
          getGrip(places[index].source),
        ]),
      };
    }),
    {
      from: last.release,
      to: Math.min(MATERIAL_CUES.close, last.release + RETREAT),
      route: getEmptyRoute([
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
  /** The theme's curve for parts, followed only where it makes headway. */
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
          easing: _keepPace,
        }),
  };
}
