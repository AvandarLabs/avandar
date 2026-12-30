import assert from "node:assert/strict";
import test from "node:test";
import { nodeTraversalInputSchema } from "../../../presets/NodeTraversal/NodeTraversal.schema";
import {
  getInkReachFromPoint,
  readTraversalInk,
  type InkStroke,
} from "./traversalInk";
import {
  CLASSIC_TRIM,
  CROWDED_INPUT,
  drawTraversal,
  getClassicHopsFromInput,
  makeCrowdedInputs,
  TRAVERSAL_SCENES,
} from "./traversalScenes";
import type { NodeTraversalInput } from "../../../presets/NodeTraversal/NodeTraversal.schema";

/** A line this long reads as a line and not as a dot by its arrowhead. */
const READABLE_LENGTH = 10;

type LineCheck = {
  lines: readonly InkStroke[];
  heads: readonly InkStroke[];
  from: Readonly<{ x: number; y: number }>;
  to: Readonly<{ x: number; y: number }>;
  row: string;
};

/**
 * One unbroken run of the line shows outside its arrowhead. Only two nodes
 * whose perimeters meet have no line, since nothing is left between them.
 */
function _assertLineShows({
  lines,
  heads,
  from,
  to,
  row,
}: Readonly<LineCheck>): void {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  if (distance <= CLASSIC_TRIM * 2) {
    return;
  }
  const headEnd = Math.max(
    CLASSIC_TRIM,
    ...heads.flatMap(({ points }) => {
      return points.map(({ x, y }) => {
        return (
          ((to.x - x) * (to.x - from.x) + (to.y - y) * (to.y - from.y)) /
          distance
        );
      });
    }),
  );
  const shown = Math.max(
    0,
    ...lines.map((line) => {
      const reach = getInkReachFromPoint({ stroke: line, point: to });
      return line.opacity > 0
        ? reach.farthest - Math.max(reach.nearest, headEnd)
        : 0;
    }),
  );
  const room = distance - CLASSIC_TRIM - headEnd;
  assert.ok(
    shown >= Math.min(READABLE_LENGTH, room) - 0.5,
    `${row}: ${shown} of the line shows, with room for ${room}`,
  );
}

function _assertEveryLineShows({
  input,
  row,
}: Readonly<{ input: NodeTraversalInput; row: string }>): void {
  assert.equal(nodeTraversalInputSchema.safeParse(input).success, true, row);
  // Frame 55 is past the last edge and before the first dock of any walk.
  const settled = readTraversalInk(drawTraversal({ input, frame: 55 }));
  const ended = readTraversalInk(drawTraversal({ input, frame: 150 }));
  const ownedBy = (owner: number | string) => {
    return (stroke: InkStroke) => {
      return stroke.owner === String(owner);
    };
  };
  input.edges.forEach(([fromIndex, toIndex]) => {
    const owner = `${fromIndex}-${toIndex}`;
    _assertLineShows({
      lines: settled.shafts.filter(ownedBy(owner)),
      heads: settled.neutralHeads.filter(ownedBy(owner)),
      from: input.nodes[fromIndex],
      to: input.nodes[toIndex],
      row: `${row} edge ${owner}`,
    });
  });
  getClassicHopsFromInput(input).forEach((hop) => {
    _assertLineShows({
      lines: ended.trails.filter(ownedBy(hop.hopIndex)),
      heads: ended.accentHeads.filter(ownedBy(hop.hopIndex)),
      from: input.nodes[hop.fromIndex],
      to: input.nodes[hop.toIndex],
      row: `${row} hop ${hop.hopIndex}`,
    });
  });
}

test("a label that covers a whole edge leaves its line and its trail visible", () => {
  _assertEveryLineShows({ input: CROWDED_INPUT, row: "crowded" });
  [43, 150].forEach((frame) => {
    const { shafts } = readTraversalInk(
      drawTraversal({ input: CROWDED_INPUT, frame }),
    );
    assert.deepEqual(
      [
        ...new Set(
          shafts.map(({ owner }) => {
            return owner;
          }),
        ),
      ],
      ["0-1", "1-2", "2-3", "3-4", "4-5", "5-6"],
      `f${frame}`,
    );
  });
});

test("every edge and trail of a walk stays visible, whatever its labels cover", () => {
  Object.entries(TRAVERSAL_SCENES).forEach(([scene, input]) => {
    _assertEveryLineShows({ input, row: scene });
  });
  makeCrowdedInputs(60).forEach((input, index) => {
    _assertEveryLineShows({ input, row: `crowded walk ${index}` });
  });
});
