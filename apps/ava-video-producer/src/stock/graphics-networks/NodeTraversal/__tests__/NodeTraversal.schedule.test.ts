import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  NODE_TRAVERSAL_DEFAULT_INPUT,
  nodeTraversalChangedInput,
  nodeTraversalDenseInput,
} from "../../../presets/NodeTraversal/NodeTraversal.fixtures";
import { nodeTraversalInputSchema } from "../../../presets/NodeTraversal/NodeTraversal.schema";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { getTraversalScheduleFromRoute } from "../getTraversalScheduleFromRoute";
import type { VideoThemePatch } from "../../../../videoTheme/videoTheme.types";
import type { NodeTraversalInput } from "../../../presets/NodeTraversal/NodeTraversal.schema";

type RenderOptions = Readonly<{
  input: NodeTraversalInput;
  frame: number;
  patches?: VideoThemePatch[];
}>;

function _renderTraversal({
  input,
  frame,
  patches = [],
}: RenderOptions): string {
  if (patches.length === 0) {
    return renderToStaticMarkup(
      createElement(StockGraphic, { preset: "node-traversal", frame, input }),
    );
  }
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "classic",
    patches,
  });
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [],
  });
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(StockGraphic, {
        preset: "node-traversal",
        frame,
        input,
      }),
    }),
  );
}

function _summary(markup: string): string | undefined {
  return markup.match(/data-route-summary="([^"]*)"/u)?.[1];
}

function _marker(markup: string): [number, number] {
  const found = [...markup.matchAll(/data-active-marker/gu)];
  assert.equal(found.length, 1, "exactly one active marker");
  const circle = markup.match(
    /<circle[^>]*data-active-marker[^>]*cx="([^"]+)" cy="([^"]+)"/u,
  );
  assert.ok(circle, "active marker circle");
  return [Number(circle[1]), Number(circle[2])];
}

function _visited(markup: string): boolean[] {
  return [
    ...markup.matchAll(
      /data-traversal-node="(\d+)" data-visited="(true|false)"/gu,
    ),
  ]
    .sort((left, right) => {
      return Number(left[1]) - Number(right[1]);
    })
    .map((match) => {
      return match[2] === "true";
    });
}

test("two, five and seven stops complete by f150 at the slowest tempo", () => {
  const patches: VideoThemePatch[] = [
    { other: { video: { semantic: { motion: { tempo: 0.8 } } } } },
  ];
  const twoStop: NodeTraversalInput = {
    ...NODE_TRAVERSAL_DEFAULT_INPUT,
    route: [0, 1],
  };
  [twoStop, NODE_TRAVERSAL_DEFAULT_INPUT, nodeTraversalDenseInput].forEach(
    (input) => {
      assert.equal(nodeTraversalInputSchema.safeParse(input).success, true);
      const markup = _renderTraversal({ input, frame: 150, patches });
      const full = input.route
        .map((index) => {
          return input.nodes[index].label;
        })
        .join(" → ");
      assert.equal(_summary(markup), full);
      const last = input.nodes[input.route.at(-1) ?? 0];
      assert.deepEqual(_marker(markup), [last.x, last.y]);
    },
  );
});

test("a repeated node is summarized and visited by occurrence", () => {
  const input: NodeTraversalInput = {
    nodes: [
      { x: 150, y: 300, label: "A" },
      { x: 480, y: 300, label: "B" },
      { x: 810, y: 300, label: "C" },
    ],
    edges: [
      [0, 1],
      [1, 0],
      [1, 2],
    ],
    route: [0, 1, 0, 1, 2],
    showRouteLabel: true,
  };
  assert.equal(nodeTraversalInputSchema.safeParse(input).success, true);
  const done = _renderTraversal({ input, frame: 150 });
  assert.equal(_summary(done), "A → B → A → B → C");
  const schedule = getTraversalScheduleFromRoute({
    nodes: input.nodes,
    route: input.route,
    trim: 38.5,
  });
  const secondVisit = _renderTraversal({ input, frame: schedule[1].dockFrame });
  assert.equal(_summary(secondVisit), "A → B → A");
  assert.deepEqual(_marker(secondVisit), [150, 300]);
});

test("duplicate labels keep separate nodes and a repeated summary", () => {
  const input: NodeTraversalInput = {
    nodes: [
      { x: 150, y: 300, label: "X" },
      { x: 480, y: 300, label: "X" },
      { x: 810, y: 300, label: "Y" },
    ],
    edges: [
      [0, 1],
      [1, 2],
    ],
    route: [0, 1, 2],
    showRouteLabel: true,
  };
  const markup = _renderTraversal({ input, frame: 150 });
  assert.equal(_summary(markup), "X → X → Y");
  assert.deepEqual(_visited(markup), [true, true, true]);
});

test("reciprocal edges are offset and coincident nodes stay finite", () => {
  const reciprocal: NodeTraversalInput = {
    nodes: [
      { x: 200, y: 300, label: "A" },
      { x: 600, y: 300, label: "B" },
      { x: 810, y: 300, label: "C" },
    ],
    edges: [
      [0, 1],
      [1, 0],
      [1, 2],
    ],
    route: [0, 1, 2],
    showRouteLabel: true,
  };
  const markup = _renderTraversal({ input: reciprocal, frame: 90 });
  assert.doesNotMatch(markup, /NaN|Infinity/u);
  const forward = markup.match(
    /data-traversal-edge="0-1"[\s\S]*?\bd="M(-?[\d.]+) (-?[\d.]+)/u,
  );
  const backward = markup.match(
    /data-traversal-edge="1-0"[\s\S]*?\bd="M(-?[\d.]+) (-?[\d.]+)/u,
  );
  assert.ok(forward && backward);
  assert.notEqual(forward[2], backward[2]);
  const coincident: NodeTraversalInput = {
    nodes: [
      { x: 200, y: 300, label: "A" },
      { x: 200, y: 300, label: "B" },
      { x: 700, y: 300, label: "C" },
    ],
    edges: [
      [0, 1],
      [1, 2],
    ],
    route: [0, 1, 2],
    showRouteLabel: true,
  };
  assert.equal(nodeTraversalInputSchema.safeParse(coincident).success, true);
  const coincidentMarkup = _renderTraversal({ input: coincident, frame: 150 });
  assert.doesNotMatch(coincidentMarkup, /NaN|Infinity/u);
  assert.equal(_summary(coincidentMarkup), "A → B → C");
  assert.deepEqual(_marker(coincidentMarkup), [700, 300]);
});

test("the changed route hides its summary and leaves the other branch neutral", () => {
  [43, 90, 150].forEach((frame) => {
    const markup = _renderTraversal({
      input: nodeTraversalChangedInput,
      frame,
    });
    assert.equal(_summary(markup), undefined, `f${frame}`);
    assert.doesNotMatch(markup, /data-route-summary/u);
  });
  const done = _renderTraversal({
    input: nodeTraversalChangedInput,
    frame: 150,
  });
  assert.deepEqual(_visited(done), [
    true,
    true,
    false,
    true,
    false,
    true,
    true,
  ]);
});

test("the summary card reserves the full route while the prefix grows", () => {
  const input: NodeTraversalInput = {
    ...nodeTraversalDenseInput,
    nodes: nodeTraversalDenseInput.nodes.map((node, index) => {
      return { ...node, label: `MMMMMMM${index}` };
    }),
  };
  const heights = [43, 90, 150].map((frame) => {
    const markup = _renderTraversal({ input, frame });
    const card = markup.match(
      /<rect x="520" y="44" width="376" height="([^"]+)"/u,
    );
    assert.ok(card, `summary card f${frame}`);
    return card[1];
  });
  assert.equal(heights[1], heights[0]);
  assert.equal(heights[2], heights[0]);
  assert.equal(_summary(_renderTraversal({ input, frame: 43 })), "MMMMMMM0");
});

test("theme extremes keep the default dock frames and one marker", () => {
  const rows: Array<{ name: string; patches: VideoThemePatch[] }> = [
    {
      name: "heavy lines",
      patches: [{ other: { video: { semantic: { stroke: { scale: 3 } } } } }],
    },
    {
      name: "tempo 0.8 stagger 3",
      patches: [
        {
          other: {
            video: { semantic: { motion: { tempo: 0.8, staggerScale: 3 } } },
          },
        },
      ],
    },
    {
      name: "tempo 1.5 stagger 0",
      patches: [
        {
          other: {
            video: { semantic: { motion: { tempo: 1.5, staggerScale: 0 } } },
          },
        },
      ],
    },
    {
      name: "travel runs back",
      patches: [
        {
          other: {
            video: {
              semantic: { motion: { travel: { easing: [0.25, 2, 0.75, -1] } } },
            },
          },
        },
      ],
    },
    {
      name: "travel overshoots",
      patches: [
        {
          other: {
            video: {
              semantic: {
                motion: { travel: { easing: [0.34, 1.56, 0.64, 1] } },
              },
            },
          },
        },
      ],
    },
    {
      name: "loop fade 30",
      patches: [
        {
          other: {
            video: { semantic: { motion: { loopFade: { graphic: 30 } } } },
          },
        },
      ],
    },
    {
      name: "label 40",
      patches: [
        {
          other: {
            video: {
              semantic: { text: { graphic: { label: { size: "40px" } } } },
            },
          },
        },
      ],
    },
  ];
  rows.forEach(({ name, patches }) => {
    const before = _renderTraversal({
      input: NODE_TRAVERSAL_DEFAULT_INPUT,
      frame: 61,
      patches,
    });
    const at = _renderTraversal({
      input: NODE_TRAVERSAL_DEFAULT_INPUT,
      frame: 62,
      patches,
    });
    assert.equal(_summary(before), "A", name);
    assert.equal(_summary(at), "A → C", name);
    assert.deepEqual(_marker(at), [310, 424], name);
    assert.doesNotMatch(at, /NaN|Infinity/u);
  });
});

test("the marker never moves away from its dock on quarter frames", () => {
  const patches: VideoThemePatch[] = [
    {
      other: {
        video: {
          semantic: { motion: { travel: { easing: [0.25, 2, 0.75, -1] } } },
        },
      },
    },
  ];
  let previous = Number.POSITIVE_INFINITY;
  for (let frame = 44; frame <= 62; frame += 0.25) {
    const [x, y] = _marker(
      _renderTraversal({ input: NODE_TRAVERSAL_DEFAULT_INPUT, frame, patches }),
    );
    const distance = Math.hypot(x - 310, y - 424);
    assert.ok(
      distance <= previous + 1e-9,
      `f${frame}: ${previous} to ${distance}`,
    );
    previous = distance;
  }
  assert.equal(previous, 0);
});

test("remaining travel is shared by trimmed edge length, not equally", () => {
  const schedule = getTraversalScheduleFromRoute({
    nodes: [
      { x: 0, y: 0, label: "A" },
      { x: 100, y: 0, label: "B" },
      { x: 500, y: 0, label: "C" },
    ],
    route: [0, 1, 2],
    trim: 0,
  });
  // 87 travel frames: 8 each plus 71 shared 100:400 by largest remainder.
  assert.deepEqual(
    schedule.map((hop) => {
      return hop.dockFrame - hop.travelStartFrame;
    }),
    [22, 65],
  );
  assert.equal(schedule.at(-1)?.dockFrame, 134);
});
