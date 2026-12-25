import { makeBucketMap } from "@avandar/utils";
import type { GraphEdge } from "../../scenes.types";
import type { NodeRects } from "./ringedGraph.types";

/** Least distance between parallel edges, so that packets pass each other. */
const SPACING_IN_RADII = 2.5;

/** One edge's sideways place among the edges between the same two cards. */
export type Lane = Readonly<{
  /** Sideways shift from the line between the two centers, in pixels. */
  shift: number;
  /** Distance to the nearest parallel edge, or infinity without one. */
  room: number;
}>;

type Place = Readonly<{ id: string; shift: number }>;

/** Edges of one pair of cards may run either way, so a pair has one order. */
function _getPair({ from, to }: GraphEdge): Readonly<{
  key: string;
  side: 1 | -1;
}> {
  return from < to
    ? { key: `${from} ${to}`, side: 1 }
    : { key: `${to} ${from}`, side: -1 };
}

/** How far a line may shift sideways and still start and end on both cards. */
function _getMostShift({
  edge,
  rects,
}: Readonly<{ edge: GraphEdge; rects: NodeRects }>): number {
  const [a, b] = [rects.get(edge.from)!, rects.get(edge.to)!];
  const dx = b.x + b.width / 2 - (a.x + a.width / 2);
  const dy = b.y + b.height / 2 - (a.y + a.height / 2);
  const length = Math.hypot(dx, dy) || 1;
  const [sideX, sideY] = [Math.abs(dy) / length, Math.abs(dx) / length];
  return Math.min(
    ...[a, b].map(({ width, height }) => {
      return Math.min(
        sideX === 0 ? Infinity : width / 2 / sideX,
        sideY === 0 ? Infinity : height / 2 / sideY,
      );
    }),
  );
}

/** Moves places that stand too close apart, around the same middle. */
function _spread({
  places,
  spacing,
  most,
}: Readonly<{
  places: readonly Place[];
  spacing: number;
  most: number;
}>): Place[] {
  const last = places.length - 1;
  const step = last === 0 ? spacing : Math.min(spacing, (2 * most) / last);
  const apart = places.reduce<number[]>((found, { shift }, index) => {
    found.push(index === 0 ? shift : Math.max(shift, found[index - 1] + step));
    return found;
  }, []);
  const moved = apart.reduce((sum, shift, index) => {
    return sum + (shift - places[index].shift) / places.length;
  }, 0);
  return places.map(({ id }, index) => {
    const highest = most - step * (last - index);
    const lowest = -most + step * index;
    return {
      id,
      shift: Math.max(lowest, Math.min(highest, apart[index] - moved)),
    };
  });
}

/** The lanes of the edges between one pair of cards. */
function _listPairLanes({
  pair,
  rects,
  packetRadius,
}: Readonly<{
  pair: readonly GraphEdge[];
  rects: NodeRects;
  packetRadius: number;
}>): Array<readonly [string, Lane]> {
  const sides = new Map(
    pair.map((edge) => {
      return [edge.id, _getPair(edge).side] as const;
    }),
  );
  const places = pair
    .map(({ id, from, to, offset = 0 }) => {
      const reach =
        Math.min(rects.get(from)!.height, rects.get(to)!.height) / 2;
      return { id, shift: sides.get(id)! * offset * reach };
    })
    .sort((a, b) => {
      return a.shift - b.shift;
    });
  const lanes = _spread({
    places,
    spacing: packetRadius * SPACING_IN_RADII,
    most: Math.max(0, _getMostShift({ edge: pair[0], rects }) - packetRadius),
  });
  return lanes.map(({ id, shift }, index) => {
    const distances = [lanes[index - 1], lanes[index + 1]].map((neighbor) => {
      return neighbor ? Math.abs(neighbor.shift - shift) : Infinity;
    });
    return [
      id,
      { shift: shift * sides.get(id)!, room: Math.min(...distances) },
    ] as const;
  });
}

/**
 * Where each edge runs beside the others between the same two cards. Edges
 * keep their authored offsets, and move apart only where a packet on one
 * would touch the next. The order in which cards are listed changes nothing.
 */
export function getLaneOffsets({
  edges,
  rects,
  packetRadius,
}: Readonly<{
  edges: readonly GraphEdge[];
  rects: NodeRects;
  packetRadius: number;
}>): Map<string, Lane> {
  const pairs = makeBucketMap(edges, {
    keyFn: (edge) => {
      return _getPair(edge).key;
    },
  });
  return new Map(
    [...pairs.values()].flatMap((pair) => {
      return _listPairLanes({ pair, rects, packetRadius });
    }),
  );
}
