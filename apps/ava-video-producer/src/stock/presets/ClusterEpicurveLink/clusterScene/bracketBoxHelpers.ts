import { prop } from "@avandar/utils";
import { MAP } from "../clusterPlaces.constants";
import type { Point } from "../../../graphics-common/graphicCommon.types";
import type { PinPlace } from "./pinPlaceHelpers";

/** Four edges in canvas units. */
export type Edges = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

/** How far the bracket stands from the middle of the pins it holds. */
export const BRACKET_PAD = 20;
/** The distances that are tried where another pin is in the way. */
const PADS = [
  ...Array.from({ length: 19 }, (_, step) => {
    return BRACKET_PAD + step;
  }),
  17,
];
/** From an edge of the bracket to the middle of a pin that it leaves free. */
const PIN_ROOM = 14;
/** From an edge of the bracket to the dot of a pin that had to move. */
const DOT_ROOM = 5;
/** From an edge of the map to the nearest bracket. */
const MAP_ROOM = 5;

/** The box around some points. */
export function getEdges(points: readonly Point[]): Edges {
  const [xs, ys] = [points.map(prop("x")), points.map(prop("y"))];
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}

type Obstacle = Point & { room: number };

/** What of other cases an edge must not run through. */
function _getObstacles(others: readonly PinPlace[]): Obstacle[] {
  return others.flatMap(({ place, pin, isTied }) => {
    return [
      { ...pin, room: PIN_ROOM },
      ...(isTied ? [{ ...place, room: DOT_ROOM }] : []),
    ];
  });
}

/**
 * The bracket around the investigated cases: their pins and the places those
 * are tied to. An edge moves outward where it would run through the pin of
 * another case, or through the dot on its place.
 */
export function getBracketBox({
  held,
  others,
}: Readonly<{ held: readonly Point[]; others: readonly PinPlace[] }>): Edges {
  const inner = getEdges(held);
  const obstacles = _getObstacles(others);
  const getEdge = ({
    from,
    sign,
    axis,
  }: Readonly<{ from: number; sign: 1 | -1; axis: "x" | "y" }>): number => {
    const [low, high] =
      axis === "x"
        ? [MAP.x + MAP_ROOM, MAP.x + MAP.width - MAP_ROOM]
        : [MAP.y + MAP_ROOM, MAP.y + MAP.height - MAP_ROOM];
    const [side, start, end] =
      axis === "x"
        ? (["y", inner.top, inner.bottom] as const)
        : (["x", inner.left, inner.right] as const);
    const pad = PADS.find((candidate) => {
      const edge = from + sign * candidate;
      return (
        edge >= low &&
        edge <= high &&
        !obstacles.some(({ room, ...point }) => {
          return (
            Math.abs(point[axis] - edge) < room &&
            point[side] > start - candidate - room &&
            point[side] < end + candidate + room
          );
        })
      );
    });
    return from + sign * (pad ?? BRACKET_PAD);
  };
  return {
    left: getEdge({ from: inner.left, sign: -1, axis: "x" }),
    right: getEdge({ from: inner.right, sign: 1, axis: "x" }),
    top: getEdge({ from: inner.top, sign: -1, axis: "y" }),
    bottom: getEdge({ from: inner.bottom, sign: 1, axis: "y" }),
  };
}
