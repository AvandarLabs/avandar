import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { nodeTraversalInputSchema } from "../../../presets/NodeTraversal/NodeTraversal.schema";
import {
  getInkGapFromLineEnd,
  getInkReachFromPoint,
  getInkSpreadFromAxis,
  readTraversalInk,
  type InkStroke,
  type TraversalInk,
} from "./traversalInk";
import {
  CLASSIC_NODE_RADIUS,
  CLASSIC_TRIM,
  drawTraversal,
  getClassicHopsFromInput,
  TRAVERSAL_SCENES,
  TRAVERSAL_THEMES,
} from "./traversalScenes";
import type { NodeTraversalInput } from "../../../presets/NodeTraversal/NodeTraversal.schema";
import type { TraversalHop } from "../getTraversalScheduleFromRoute";

const SCENES = Object.entries(TRAVERSAL_SCENES);

function _ownedBy({
  strokes,
  owner,
}: Readonly<{ strokes: readonly InkStroke[]; owner: number | string }>) {
  return strokes.filter((stroke) => {
    return stroke.owner === String(owner) && stroke.opacity > 0;
  });
}

function _getHopPoints({
  input,
  hop,
}: Readonly<{ input: NodeTraversalInput; hop: TraversalHop }>) {
  return { from: input.nodes[hop.fromIndex], to: input.nodes[hop.toIndex] };
}

/** The half width of an arrowhead's front half and of its back half. */
function _getHeadSpreads({
  head,
  from,
  to,
}: Readonly<{
  head: InkStroke;
  from: Readonly<{ x: number; y: number }>;
  to: Readonly<{ x: number; y: number }>;
}>) {
  const { nearest, farthest } = getInkReachFromPoint({
    stroke: head,
    point: to,
  });
  const [front, back] = [true, false].map((isFront) => {
    const points = head.points.filter(({ x, y }) => {
      const reach = Math.hypot(x - to.x, y - to.y);
      return reach < (nearest + farthest) / 2 === isFront;
    });
    return getInkSpreadFromAxis({ stroke: { ...head, points }, from, to });
  });
  return { front, back };
}

/** A tip wider than the trail, painted over it, outside the target's disc. */
function _assertAccentHead({
  ink,
  input,
  hop,
  row,
}: Readonly<{
  ink: TraversalInk;
  input: NodeTraversalInput;
  hop: TraversalHop;
  row: string;
}>): void {
  const name = `${row} hop ${hop.hopIndex}`;
  const { from, to } = _getHopPoints({ input, hop });
  const heads = _ownedBy({ strokes: ink.accentHeads, owner: hop.hopIndex });
  // Every hop's trail has the same paint, and text can cover a whole one.
  const [trail] = ink.trails;
  assert.ok(heads.length > 0, `${name} has an accent arrowhead`);
  const lastTrail = Math.max(...ink.trails.map(prop("order")));
  heads.forEach((head) => {
    assert.ok(
      head.color === trail.color || head.fill === trail.color,
      `${name} arrowhead colour`,
    );
    assert.equal(head.opacity, 1, `${name} arrowhead opacity`);
    assert.ok(head.order > lastTrail, `${name} arrowhead over every trail`);
  });
  const head = { ...heads[0], points: heads.flatMap(prop("points")) };
  const { nearest: tip } = getInkReachFromPoint({
    stroke: head,
    point: to,
  });
  // This theme's sketch wanders further than the gap around a node.
  assert.ok(
    row === "wildest-lines" || tip - trail.halfWidth > CLASSIC_NODE_RADIUS,
    `${name} arrowhead outside the node: ${tip - trail.halfWidth}`,
  );
  const { front, back } = _getHeadSpreads({ head, from, to });
  assert.ok(back > front, `${name} arrowhead points at its node`);
  assert.ok(
    back >= trail.halfWidth * 2,
    `${name} arrowhead ${back} against trail ${trail.halfWidth}`,
  );
}

SCENES.forEach(([scene, input]) => {
  test(`${scene}: each hop gains its accent arrowhead on its dock frame and keeps it to the loop fade`, () => {
    assert.equal(nodeTraversalInputSchema.safeParse(input).success, true);
    const hops = getClassicHopsFromInput(input);
    const frames = [
      ...hops.flatMap(({ dockFrame }) => {
        return [dockFrame - 1, dockFrame];
      }),
      140,
      167,
    ];
    frames.forEach((frame) => {
      const ink = readTraversalInk(drawTraversal({ input, frame }));
      hops.forEach((hop) => {
        const row = `f${frame}`;
        if (frame >= hop.dockFrame) {
          _assertAccentHead({ ink, input, hop, row });
          return;
        }
        assert.deepEqual(
          _ownedBy({ strokes: ink.accentHeads, owner: hop.hopIndex }),
          [],
          `${row} hop ${hop.hopIndex} is not docked yet`,
        );
      });
    });
  });
});

test("each hop keeps an accent arrowhead wider than its trail under every theme", () => {
  const input = TRAVERSAL_SCENES.dense;
  TRAVERSAL_THEMES.forEach((extreme) => {
    const markup = drawTraversal({ input, frame: 140, extreme });
    const ink = readTraversalInk(markup);
    getClassicHopsFromInput(input).forEach((hop) => {
      _assertAccentHead({ ink, input, hop, row: extreme.name });
    });
  });
});

/** Every arrowhead that shows touches the painted end of its shaft. */
function _assertHeadsTouchShafts({
  ink,
  row,
}: Readonly<{ ink: TraversalInk; row: string }>): number {
  const visible = ink.neutralHeads.filter((head) => {
    return head.opacity > 0;
  });
  visible.forEach((head) => {
    const shaft = ink.shafts.filter(propEq("owner", head.owner)).at(-1);
    assert.ok(shaft, `${row} edge ${head.owner} has a shaft`);
    const gap = getInkGapFromLineEnd({ line: shaft, other: head });
    assert.ok(
      gap <= 0,
      `${row} edge ${head.owner}: the arrowhead shows ${gap} ahead of its shaft`,
    );
  });
  return visible.length;
}

test("a neutral arrowhead never shows before its shaft touches it", () => {
  const motions = [
    { tempo: 1, staggerScale: 1, scale: 1 },
    { tempo: 0.8, staggerScale: 3, scale: 1 },
    { tempo: 1.5, staggerScale: 0, scale: 3 },
  ];
  (["default", "dense"] as const).forEach((scene) => {
    motions.forEach(({ scale, ...motion }) => {
      const extreme = {
        name: `tempo ${motion.tempo} stagger ${motion.staggerScale}`,
        themeId: "classic",
        patches: [
          { other: { video: { semantic: { motion, stroke: { scale } } } } },
        ],
      };
      const counts = Array.from({ length: 80 }, (_, index) => {
        const frame = 12 + index;
        const input = TRAVERSAL_SCENES[scene];
        return _assertHeadsTouchShafts({
          ink: readTraversalInk(drawTraversal({ input, frame, extreme })),
          row: `${scene} ${extreme.name} f${frame}`,
        });
      });
      assert.equal(counts[0], 0, `${extreme.name} opens without arrowheads`);
      assert.ok(Math.max(...counts) > 0, `${extreme.name} paints arrowheads`);
    });
  });
});

test("every neutral arrowhead is whole once the graph has settled", () => {
  const { neutralHeads } = readTraversalInk(
    drawTraversal({ input: TRAVERSAL_SCENES.default, frame: 61 }),
  );
  assert.deepEqual(
    neutralHeads.map(prop("opacity")),
    TRAVERSAL_SCENES.default.edges.map(() => {
      return 1;
    }),
  );
});

test("the arrowhead of a line without any width is whole once its shaft is drawn", () => {
  const { neutralHeads } = readTraversalInk(
    drawTraversal({
      input: TRAVERSAL_SCENES.default,
      frame: 61,
      extreme: {
        name: "no-line-weight",
        themeId: "classic",
        patches: [{ other: { video: { semantic: { stroke: { scale: 0 } } } } }],
      },
    }),
  );
  assert.deepEqual(
    neutralHeads.map(prop("opacity")),
    TRAVERSAL_SCENES.default.edges.map(() => {
      return 1;
    }),
  );
});

test("an edge shows one arrowhead, the accent one once its hop has docked", () => {
  const input = TRAVERSAL_SCENES.dense;
  const { neutralHeads } = readTraversalInk(
    drawTraversal({ input, frame: 150 }),
  );
  assert.deepEqual(neutralHeads.map(prop("owner")), ["0-2", "4-6"]);
});

SCENES.forEach(([scene, input]) => {
  test(`${scene}: the trail touches both perimeters on each dock frame`, () => {
    getClassicHopsFromInput(input).forEach((hop) => {
      const { from, to } = _getHopPoints({ input, hop });
      const gapsAt = (frame: number) => {
        const trails = _ownedBy({
          strokes: readTraversalInk(drawTraversal({ input, frame })).trails,
          owner: hop.hopIndex,
        });
        const reachOf = (point: typeof from) => {
          return Math.min(
            ...trails.map((stroke) => {
              return getInkReachFromPoint({ stroke, point }).nearest;
            }),
          );
        };
        return {
          source: reachOf(from) - CLASSIC_TRIM,
          target: reachOf(to) - CLASSIC_TRIM,
        };
      };
      const docked = gapsAt(hop.dockFrame);
      const name = `hop ${hop.hopIndex}`;
      assert.ok(docked.source <= 1, `${name} leaves its node ${docked.source}`);
      assert.ok(docked.target <= 1, `${name} touches ${docked.target}`);
    });
  });
});

test("an arrowhead shrinks to fit a short edge", () => {
  const input: NodeTraversalInput = {
    nodes: [
      { x: 300, y: 300, label: "A" },
      { x: 390, y: 300, label: "B" },
      { x: 700, y: 300, label: "C" },
    ],
    edges: [
      [0, 1],
      [1, 2],
    ],
    route: [0, 1, 2],
    showRouteLabel: false,
  };
  const ink = readTraversalInk(drawTraversal({ input, frame: 150 }));
  const [short] = _ownedBy({ strokes: ink.accentHeads, owner: 0 });
  assert.ok(short, "the short hop has an arrowhead");
  const reach = getInkReachFromPoint({ stroke: short, point: input.nodes[0] });
  assert.ok(
    reach.nearest >= CLASSIC_TRIM,
    `clear of its source: ${reach.nearest}`,
  );
  const spread = getInkSpreadFromAxis({
    stroke: short,
    from: input.nodes[0],
    to: input.nodes[1],
  });
  assert.ok(spread > 3.5, `still wider than the trail: ${spread}`);
});
