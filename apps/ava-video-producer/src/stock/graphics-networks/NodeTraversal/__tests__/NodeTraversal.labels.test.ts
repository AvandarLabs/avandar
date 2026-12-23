import assert from "node:assert/strict";
import test from "node:test";
import { getInkGapToBox, readTraversalInk } from "./traversalInk";
import {
  CLASSIC_NODE_RADIUS,
  drawTraversal,
  TRAVERSAL_SCENES,
  TRAVERSAL_THEMES,
} from "./traversalScenes";
import type { NodeTraversalInput } from "../../../presets/NodeTraversal/NodeTraversal.schema";

const SCENES = Object.entries(TRAVERSAL_SCENES);

/** Each line or arrowhead whose ink runs into a node's text on the frame. */
function _getStrikes(markup: string): string[] {
  const ink = readTraversalInk(markup);
  const strokes = Object.entries({
    shaft: ink.shafts,
    "neutral head": ink.neutralHeads,
    trail: ink.trails,
    "accent head": ink.accentHeads,
  }).flatMap(([kind, kindStrokes]) => {
    return kindStrokes
      .filter(({ opacity }) => {
        return opacity > 0;
      })
      .map((stroke) => {
        return { kind, stroke };
      });
  });
  assert.ok(strokes.length > 0 && ink.labels.length > 0, "the frame paints");
  return strokes.flatMap(({ kind, stroke }) => {
    return ink.labels
      .filter((box) => {
        return getInkGapToBox({ stroke, box }) < 0;
      })
      .map((box) => {
        return `${kind} ${stroke.owner} into "${box.text}" of node ${box.nodeIndex}`;
      });
  });
}

SCENES.forEach(([scene, input]) => {
  test(`${scene}: no edge, trail or arrowhead strikes a node label`, () => {
    [43, 90, 150].forEach((frame) => {
      assert.deepEqual(
        _getStrikes(drawTraversal({ input, frame })),
        [],
        `f${frame}`,
      );
    });
  });
});

/**
 * The wildest sketch wanders further than the room around a node, and a
 * 96 px detail is wider than the room between a node and the canvas edge, so
 * neither can promise a gap.
 */
const NO_GAP_THEMES = ["wildest-lines", "font-step-3xs-at-96"];

/** Eight letters this large are wider than the free room at some node. */
const NO_GAP_LONG_LABEL_THEMES = [
  ...NO_GAP_THEMES,
  "font-step-xl-at-36",
  "font-step-xl-at-40",
  "font-step-xl-at-96",
];

test("no edge strikes a node label under any theme with room for it", () => {
  NO_GAP_THEMES.forEach((name) => {
    assert.ok(
      TRAVERSAL_THEMES.some((theme) => {
        return theme.name === name;
      }),
      `${name} exists`,
    );
  });
  (["dense", "column", "long labels"] as const).forEach((scene) => {
    TRAVERSAL_THEMES.filter(({ name }) => {
      return scene === "long labels"
        ? !NO_GAP_LONG_LABEL_THEMES.includes(name)
        : !NO_GAP_THEMES.includes(name);
    }).forEach((extreme) => {
      const input = TRAVERSAL_SCENES[scene];
      assert.deepEqual(
        _getStrikes(drawTraversal({ input, frame: 150, extreme })),
        [],
        `${scene} ${extreme.name}`,
      );
    });
  });
});

test("wide 36 and 40 px labels touch one arrowhead, at the node with no room", () => {
  const input = TRAVERSAL_SCENES["long labels"];
  ["font-step-xl-at-36", "font-step-xl-at-40"].forEach((name) => {
    const extreme = TRAVERSAL_THEMES.find((theme) => {
      return theme.name === name;
    });
    assert.ok(extreme, `${name} exists`);
    assert.deepEqual(
      _getStrikes(drawTraversal({ input, frame: 150, extreme })),
      ['accent head 5 into "WWWWWWWW" of node 6'],
      name,
    );
  });
});

/** Wide labels on a walk through each point in turn. */
function _makeWideWalk(
  points: ReadonlyArray<readonly [number, number]>,
): NodeTraversalInput {
  return {
    nodes: points.map(([x, y], index) => {
      return { x, y, label: `WWWWWWW${"ABCDE"[index]}` };
    }),
    edges: points.slice(1).map((_, index) => {
      return [index, index + 1];
    }),
    route: points.map((_, index) => {
      return index;
    }),
    showRouteLabel: false,
  };
}

test("text slides along its node where only that clears the arrowheads", () => {
  const input = _makeWideWalk([
    [340, 190],
    [340, 370],
    [650, 200],
    [540, 190],
    [440, 250],
  ]);
  assert.deepEqual(_getStrikes(drawTraversal({ input, frame: 150 })), []);
});

test("text sits out past the arrowheads where only that clears them", () => {
  const input = _makeWideWalk([
    [590, 220],
    [340, 250],
    [590, 410],
    [470, 240],
  ]);
  assert.deepEqual(_getStrikes(drawTraversal({ input, frame: 150 })), []);
});

function _getLabelBaselines(markup: string): number[] {
  return [
    ...markup.matchAll(
      /data-traversal-node="\d+"[\s\S]*?<text x="[^"]+" y="([^"]+)"/gu,
    ),
  ].map((match) => {
    return Number(match[1]);
  });
}

test("a label keeps its place below its node unless an edge runs there", () => {
  const below = (input: NodeTraversalInput) => {
    return input.nodes.map(({ y }) => {
      return y + 59;
    });
  };
  (["default", "changed", "repeated"] as const).forEach((scene) => {
    const input = TRAVERSAL_SCENES[scene];
    assert.deepEqual(
      _getLabelBaselines(drawTraversal({ input, frame: 150 })),
      below(input),
      scene,
    );
  });
  const dense = TRAVERSAL_SCENES.dense;
  const moved = _getLabelBaselines(
    drawTraversal({ input: dense, frame: 150 }),
  ).flatMap((baseline, index) => {
    return baseline === below(dense)[index] ? [] : [index];
  });
  assert.deepEqual(moved, [1, 4], "only B and E move");
});

test("a moved label stays in the canvas, off the header, the nodes and the other labels", () => {
  (["dense", "column", "hub"] as const).forEach((scene) => {
    const input = TRAVERSAL_SCENES[scene];
    const { labels } = readTraversalInk(drawTraversal({ input, frame: 150 }));
    labels.forEach((box, index) => {
      const row = `${scene} "${box.text}"`;
      assert.ok(box.left >= 0 && box.right <= 960, `${row} in the canvas`);
      assert.ok(box.top >= 74 && box.bottom <= 551, `${row} off the header`);
      input.nodes.forEach((node, nodeIndex) => {
        const reach = Math.hypot(
          Math.max(box.left - node.x, 0, node.x - box.right),
          Math.max(box.top - node.y, 0, node.y - box.bottom),
        );
        assert.ok(
          reach >= CLASSIC_NODE_RADIUS + 9,
          `${row} off node ${nodeIndex}`,
        );
      });
      labels.slice(index + 1).forEach((other) => {
        const isApart =
          other.left >= box.right ||
          other.right <= box.left ||
          other.top >= box.bottom ||
          other.bottom <= box.top ||
          other.nodeIndex === box.nodeIndex;
        assert.ok(isApart, `${row} off "${other.text}"`);
      });
    });
  });
});
