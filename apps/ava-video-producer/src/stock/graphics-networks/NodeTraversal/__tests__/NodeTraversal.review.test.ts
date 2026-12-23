import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  NODE_TRAVERSAL_DEFAULT_INPUT,
  nodeTraversalDenseInput,
} from "../../../presets/NodeTraversal/NodeTraversal.fixtures";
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

function _routeStepLine({
  markup,
  step,
}: Readonly<{
  markup: string;
  step: number;
}>): [number, number, number, number] {
  const group = markup.match(
    new RegExp(
      `data-route-step="${step}"[\\s\\S]*?<line x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)"`,
      "u",
    ),
  );
  assert.ok(group, `route step ${step} line`);
  return [
    Number(group[1]),
    Number(group[2]),
    Number(group[3]),
    Number(group[4]),
  ];
}

function _lineLength(line: [number, number, number, number]): number {
  return Math.hypot(line[2] - line[0], line[3] - line[1]);
}

const DEFAULT_LABELS = NODE_TRAVERSAL_DEFAULT_INPUT.route.map((index) => {
  return NODE_TRAVERSAL_DEFAULT_INPUT.nodes[index].label;
});

function _nodeChunk({
  markup,
  index,
}: Readonly<{ markup: string; index: number }>): string {
  const start = markup.indexOf(`data-traversal-node="${index}"`);
  assert.ok(start >= 0, `node ${index} chunk`);
  const nextNodeAt = markup.indexOf("data-traversal-node=", start + 1);
  return markup.slice(start, nextNodeAt === -1 ? markup.length : nextNodeAt);
}

function _coreOfNode({
  markup,
  index,
}: Readonly<{ markup: string; index: number }>): { r: number; fill: string } {
  const circles = [
    ..._nodeChunk({ markup, index }).matchAll(
      /<circle cx="[^"]+" cy="[^"]+" r="([^"]+)" fill="([^"]+)"/gu,
    ),
  ].map((match) => {
    return { r: Number(match[1]), fill: match[2] };
  });
  assert.ok(circles.length > 0, `node ${index} circles`);
  return circles.reduce((smallest, circle) => {
    return circle.r < smallest.r ? circle : smallest;
  });
}

test("the docked marker carries a halo no visited node core has", () => {
  const markup = _renderTraversal({
    input: NODE_TRAVERSAL_DEFAULT_INPUT,
    frame: 65,
  });
  const halo = markup.match(
    /data-marker-halo="true"[^>]*><circle[^>]*r="([^"]+)"[^>]*stroke="([^"]+)"/u,
  );
  assert.ok(halo, "one marker halo");
  assert.equal((markup.match(/data-marker-halo/gu) ?? []).length, 1);
  const visitedCore = _coreOfNode({ markup, index: 0 });
  const dockedCore = _coreOfNode({ markup, index: 2 });
  assert.ok(
    Number(halo[1]) > Math.max(visitedCore.r, dockedCore.r),
    `halo ${halo[1]} beyond cores ${visitedCore.r}/${dockedCore.r}`,
  );
  assert.deepEqual(_marker(markup), [310, 424]);
  const repeated: NodeTraversalInput = {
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
  const schedule = getTraversalScheduleFromRoute({
    nodes: repeated.nodes,
    route: repeated.route,
    trim: 38.5,
  });
  const secondDock = _renderTraversal({
    input: repeated,
    frame: schedule[1].dockFrame,
  });
  const haloAt = secondDock.match(
    /data-marker-halo="true"[^>]*><circle[^>]*cx="([^"]+)" cy="([^"]+)"/u,
  );
  assert.ok(haloAt, "halo on the second dock");
  assert.deepEqual([Number(haloAt[1]), Number(haloAt[2])], [150, 300]);
});

test("visited cores paint in the accent and unvisited cores do not", () => {
  const markup = _renderTraversal({
    input: NODE_TRAVERSAL_DEFAULT_INPUT,
    frame: 62,
  });
  const markerFill = markup.match(
    /<circle[^>]*data-active-marker[^>]*fill="([^"]+)"/u,
  );
  assert.ok(markerFill, "marker fill");
  [0, 2].forEach((index) => {
    assert.equal(
      _coreOfNode({ markup, index }).fill,
      markerFill[1],
      `visited node ${index}`,
    );
  });
  [1, 3, 4, 5, 6].forEach((index) => {
    assert.notEqual(
      _coreOfNode({ markup, index }).fill,
      markerFill[1],
      `unvisited node ${index}`,
    );
  });
});

test("arrowhead tips land on the target perimeter pointed at the target", () => {
  const markup = _renderTraversal({
    input: NODE_TRAVERSAL_DEFAULT_INPUT,
    frame: 43,
  });
  NODE_TRAVERSAL_DEFAULT_INPUT.edges.forEach(([fromIndex, toIndex]) => {
    const arrow = markup.match(
      new RegExp(
        `data-traversal-edge="${fromIndex}-${toIndex}"[\\s\\S]*?data-arrowhead="true"[\\s\\S]*?\\bd="M(-?[\\d.]+) (-?[\\d.]+) L(-?[\\d.]+) (-?[\\d.]+) L(-?[\\d.]+) (-?[\\d.]+)"`,
        "u",
      ),
    );
    assert.ok(arrow, `arrowhead ${fromIndex}-${toIndex}`);
    const to = NODE_TRAVERSAL_DEFAULT_INPUT.nodes[toIndex];
    const tipGap = Math.hypot(Number(arrow[3]) - to.x, Number(arrow[4]) - to.y);
    const baseGap = Math.hypot(
      Number(arrow[1]) - to.x,
      Number(arrow[2]) - to.y,
    );
    assert.ok(tipGap >= 37.5 && tipGap <= 39.5, `tip trim ${tipGap}`);
    assert.ok(baseGap > tipGap + 5, `base behind tip ${baseGap} vs ${tipGap}`);
  });
});

test("the trail runs trimmed perimeter to perimeter and touches within two frames of each dock", () => {
  const trim = 38.5;
  const check = (input: NodeTraversalInput) => {
    const schedule = getTraversalScheduleFromRoute({
      nodes: input.nodes,
      route: input.route,
      trim,
    });
    schedule.forEach((hop) => {
      const from = input.nodes[hop.fromIndex];
      const to = input.nodes[hop.toIndex];
      const atDock = _routeStepLine({
        markup: _renderTraversal({ input, frame: hop.dockFrame }),
        step: hop.hopIndex,
      });
      const startGap = Math.hypot(atDock[0] - from.x, atDock[1] - from.y);
      const tipGap = Math.hypot(atDock[2] - to.x, atDock[3] - to.y);
      assert.ok(
        Math.abs(startGap - trim) <= 1.5,
        `hop ${hop.hopIndex} starts at the perimeter: ${startGap}`,
      );
      assert.ok(
        Math.abs(tipGap - trim) <= 1.5,
        `hop ${hop.hopIndex} tip touches at the dock: ${tipGap}`,
      );
      const centerDistance = Math.hypot(to.x - from.x, to.y - from.y);
      assert.ok(
        Math.abs(_lineLength(atDock) - (centerDistance - 2 * trim)) <= 1.5,
        `hop ${hop.hopIndex} trimmed length`,
      );
      const early = _routeStepLine({
        markup: _renderTraversal({ input, frame: hop.dockFrame - 3 }),
        step: hop.hopIndex,
      });
      const earlyGap = Math.hypot(early[2] - to.x, early[3] - to.y);
      assert.ok(
        earlyGap > trim + 1,
        `hop ${hop.hopIndex} not yet touching at dock-3: ${earlyGap}`,
      );
    });
  };
  check(NODE_TRAVERSAL_DEFAULT_INPUT);
  check(nodeTraversalDenseInput);
  const docks = [62, 86, 110, 134];
  docks.forEach((dock, index) => {
    const input = NODE_TRAVERSAL_DEFAULT_INPUT;
    const to = input.nodes[input.route[index + 1]];
    const line = _routeStepLine({
      markup: _renderTraversal({ input, frame: dock }),
      step: index,
    });
    assert.ok(
      Math.abs(Math.hypot(line[2] - to.x, line[3] - to.y) - trim) <= 1.5,
      `default dock f${dock}`,
    );
  });
});

test("on a reciprocal hop the traveling marker stays on its offset trail and docks on the center", () => {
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
  const schedule = getTraversalScheduleFromRoute({
    nodes: input.nodes,
    route: input.route,
    trim: 38.5,
  });
  [0, 1].forEach((hopIndex) => {
    const hop = schedule[hopIndex];
    const midFrame = (hop.travelStartFrame + hop.dockFrame) / 2;
    const markup = _renderTraversal({ input, frame: midFrame });
    const [mx, my] = _marker(markup);
    const line = _routeStepLine({ markup, step: hopIndex });
    assert.ok(
      Math.abs(my - line[1]) <= 1.5,
      `hop ${hopIndex} marker on trail line: ${my} vs ${line[1]}`,
    );
    assert.ok(Math.abs(line[1] - 300) >= 5, `hop ${hopIndex} trail offset`);
    assert.ok(mx > Math.min(line[0], line[2]) - 1, `hop ${hopIndex} marker x`);
    const docked = _renderTraversal({ input, frame: hop.dockFrame });
    const node = input.nodes[hop.toIndex];
    assert.deepEqual(_marker(docked), [node.x, node.y], `hop ${hopIndex} dock`);
  });
});

test("travel waits until its nodes and edge have arrived at the slowest staggered tempo", () => {
  const patches: VideoThemePatch[] = [
    {
      other: {
        video: { semantic: { motion: { tempo: 0.8, staggerScale: 3 } } },
      },
    },
  ];
  const input: NodeTraversalInput = {
    ...NODE_TRAVERSAL_DEFAULT_INPUT,
    route: [5, 6],
  };
  const start = NODE_TRAVERSAL_DEFAULT_INPUT.nodes[5];
  assert.deepEqual(
    _marker(_renderTraversal({ input, frame: 48, patches })),
    [start.x, start.y],
    "still docked at f48",
  );
  let firstMove: number | undefined;
  for (let frame = 44; frame <= 134 && firstMove === undefined; frame += 2) {
    const [x, y] = _marker(_renderTraversal({ input, frame, patches }));
    if (x !== start.x || y !== start.y) {
      firstMove = frame;
    }
  }
  assert.ok(firstMove !== undefined, "the walk does travel");
  const atMove = _renderTraversal({ input, frame: firstMove, patches });
  [5, 6].forEach((index) => {
    const arrived = atMove.match(
      new RegExp(
        `<g opacity="([^"]+)"[^>]*><g data-traversal-node="${index}"`,
        "u",
      ),
    );
    assert.ok(arrived, `node ${index} arrival group`);
    assert.equal(
      Number(arrived[1]),
      1,
      `node ${index} arrived by f${firstMove}`,
    );
  });
  const arrow = atMove.match(
    /data-traversal-edge="5-6"[\s\S]*?data-arrowhead="true" opacity="([^"]+)"/u,
  );
  assert.ok(arrow, "edge 5-6 arrowhead");
  assert.equal(Number(arrow[1]), 1, `edge drawn by f${firstMove}`);
  assert.deepEqual(
    _marker(_renderTraversal({ input, frame: 134, patches })),
    [842, 302],
    "still docks at f134",
  );
  const early = _renderTraversal({ input, frame: 0, patches });
  const wrap = early.match(/<g opacity="([^"]+)" data-walk-marker="true"/u);
  assert.ok(wrap, "marker group");
  assert.equal(Number(wrap[1]), 0, "marker hidden before its node arrives");
});

test("the whole picture holds identical from the settled frame to the loop fade", () => {
  const settled = _renderTraversal({
    input: NODE_TRAVERSAL_DEFAULT_INPUT,
    frame: 140,
  });
  [150, 167].forEach((frame) => {
    assert.equal(
      _renderTraversal({ input: NODE_TRAVERSAL_DEFAULT_INPUT, frame }),
      settled,
      `f${frame}`,
    );
  });
});

test("consumer crop frames show the dock the schedule gives them", () => {
  const at = (frame: number) => {
    return _renderTraversal({ input: NODE_TRAVERSAL_DEFAULT_INPUT, frame });
  };
  assert.equal(_summary(at(80.85)), "A → C");
  assert.equal(_summary(at(99.55)), "A → C → D");
  assert.doesNotMatch(at(99.55), /NaN|Infinity/u);
  [139.5, 150].forEach((frame) => {
    assert.equal(_summary(at(frame)), DEFAULT_LABELS.join(" → "), `f${frame}`);
    assert.deepEqual(_marker(at(frame)), [842, 302], `f${frame}`);
  });
});
