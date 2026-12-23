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

/** Every line and arrowhead on the frame stays off every node's text. */
function _assertLabelsClear({
  markup,
  row,
}: Readonly<{ markup: string; row: string }>): void {
  const ink = readTraversalInk(markup);
  const strokes = [
    ...ink.shafts,
    ...ink.neutralHeads,
    ...ink.trails,
    ...ink.accentHeads,
  ].filter((stroke) => {
    return stroke.opacity > 0;
  });
  assert.ok(strokes.length > 0 && ink.labels.length > 0, `${row} paints`);
  strokes.forEach((stroke) => {
    ink.labels.forEach((box) => {
      const gap = getInkGapToBox({ stroke, box });
      assert.ok(
        gap >= 0,
        `${row}: the ink of ${stroke.owner} runs ${-gap} into "${box.text}" of node ${box.nodeIndex}`,
      );
    });
  });
}

SCENES.forEach(([scene, input]) => {
  test(`${scene}: no edge, trail or arrowhead strikes a node label`, () => {
    [43, 90, 150].forEach((frame) => {
      _assertLabelsClear({
        markup: drawTraversal({ input, frame }),
        row: `f${frame}`,
      });
    });
  });
});

/**
 * Sketched lines wander off their path, and a 96 px detail is wider than the
 * room between a node and the canvas edge, so neither can promise a gap.
 */
const NO_GAP_THEMES = ["rough-lines", "wildest-lines", "font-step-3xs-at-96"];

test("no edge strikes a node label under any theme with room for it", () => {
  NO_GAP_THEMES.forEach((name) => {
    assert.ok(
      TRAVERSAL_THEMES.some((theme) => {
        return theme.name === name;
      }),
      `${name} exists`,
    );
  });
  const smooth = TRAVERSAL_THEMES.filter(({ name }) => {
    return !NO_GAP_THEMES.includes(name);
  });
  (["dense", "column"] as const).forEach((scene) => {
    smooth.forEach((extreme) => {
      _assertLabelsClear({
        markup: drawTraversal({
          input: TRAVERSAL_SCENES[scene],
          frame: 150,
          extreme,
        }),
        row: `${scene} ${extreme.name}`,
      });
    });
  });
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
