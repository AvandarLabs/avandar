import { RECIPROCAL_OFFSET } from "./NodeTraversal.constants";
import type { NodeTraversalInput } from "../../presets/NodeTraversal/NodeTraversal.schema";
import type { LineSpan } from "./traversalBoxes";

type Point = Readonly<{ x: number; y: number }>;

/** The part of a directed edge left once both painted nodes are removed. */
export type TrimmedSegment = {
  from: Point;
  to: Point;
  /** Unit travel direction; the positive x axis when the nodes coincide. */
  direction: Point;
  /** Trimmed length; zero when the painted perimeters already meet. */
  length: number;
};

type SegmentOptions = Readonly<{
  from: Point;
  to: Point;
  trim: number;
  offset?: number;
}>;

/**
 * The sideways shift of one directed edge, shared by `useTraversalLayout`
 * and the traveling marker so both follow the same line.
 *
 * A reciprocal pair shifts each direction to its own left, which puts the
 * two lines on opposite sides of the center line. Every other edge stays
 * on the center line.
 */
export function getEdgeOffsetFromEdges({
  edges,
  fromIndex,
  toIndex,
}: Readonly<{
  edges: NodeTraversalInput["edges"];
  fromIndex: number;
  toIndex: number;
}>): number {
  const hasReverse = edges.some(([from, to]) => {
    return from === toIndex && to === fromIndex;
  });
  return hasReverse ? RECIPROCAL_OFFSET : 0;
}

/**
 * An edge shortened at both ends by a node's painted perimeter.
 *
 * `useTraversalLayout` builds every edge from it, so a neutral edge, its
 * arrowhead and the traveled trail all stop at the same perimeter. A
 * coincident pair collapses to its single dock point with finite numbers.
 */
export function getTrimmedSegmentFromPoints({
  from,
  to,
  trim,
  offset = 0,
}: SegmentOptions): TrimmedSegment {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  if (distance === 0) {
    return { from, to: from, direction: { x: 1, y: 0 }, length: 0 };
  }
  const direction = {
    x: (to.x - from.x) / distance,
    y: (to.y - from.y) / distance,
  };
  const shift = { x: -direction.y * offset, y: direction.x * offset };
  const length = Math.max(0, distance - 2 * trim);
  if (length === 0) {
    // The perimeters already meet: collapse to the midpoint between the
    // centers, inside both painted bodies, never past the far center.
    const midpoint = {
      x: (from.x + to.x) / 2 + shift.x,
      y: (from.y + to.y) / 2 + shift.y,
    };
    return { from: midpoint, to: midpoint, direction, length: 0 };
  }
  const start = {
    x: from.x + direction.x * trim + shift.x,
    y: from.y + direction.y * trim + shift.y,
  };
  return {
    from: start,
    to: {
      x: start.x + direction.x * length,
      y: start.y + direction.y * length,
    },
    direction,
    length,
  };
}

/**
 * The ends of one part of a trimmed segment. `TraversalEdge` and
 * `TraversalRoute` draw an edge that breaks at a label from its parts.
 */
export function getSegmentPartFromSpan({
  segment,
  span,
}: Readonly<{ segment: TrimmedSegment; span: LineSpan }>): {
  from: Point;
  to: Point;
} {
  const { from, to } = segment;
  const at = (share: number) => {
    return share === 1
      ? to
      : {
          x: from.x + (to.x - from.x) * share,
          y: from.y + (to.y - from.y) * share,
        };
  };
  return { from: at(span.start), to: at(span.end) };
}
