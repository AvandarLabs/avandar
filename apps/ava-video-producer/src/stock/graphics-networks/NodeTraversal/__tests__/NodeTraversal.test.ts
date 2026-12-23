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
import { NodeTraversal } from "../NodeTraversal";
import { mountInDom } from "./mountInDom";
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

test("only the start is accented and summarized before travel", () => {
  const markup = _renderTraversal({
    input: NODE_TRAVERSAL_DEFAULT_INPUT,
    frame: 43,
  });
  assert.equal(_summary(markup), "A");
  assert.deepEqual(_visited(markup), [
    true,
    false,
    false,
    false,
    false,
    false,
    false,
  ]);
  assert.deepEqual(_marker(markup), [136, 302]);
});

test("each default dock advances the prefix once at its contact frame", () => {
  const docks = [62, 86, 110, 134];
  docks.forEach((dock, index) => {
    const before = _renderTraversal({
      input: NODE_TRAVERSAL_DEFAULT_INPUT,
      frame: dock - 1,
    });
    const at = _renderTraversal({
      input: NODE_TRAVERSAL_DEFAULT_INPUT,
      frame: dock,
    });
    assert.equal(
      _summary(before),
      DEFAULT_LABELS.slice(0, index + 1).join(" → "),
      `f${dock - 1}`,
    );
    assert.equal(
      _summary(at),
      DEFAULT_LABELS.slice(0, index + 2).join(" → "),
      `f${dock}`,
    );
    const node =
      NODE_TRAVERSAL_DEFAULT_INPUT.nodes[
        NODE_TRAVERSAL_DEFAULT_INPUT.route[index + 1]
      ];
    assert.deepEqual(_marker(at), [node.x, node.y], `dock f${dock}`);
    assert.ok(
      _lineLength(_routeStepLine({ markup: at, step: index })) > 0,
      `trail step ${index}`,
    );
  });
  const dwell = [62, 65, 67].map((frame) => {
    return _marker(
      _renderTraversal({ input: NODE_TRAVERSAL_DEFAULT_INPUT, frame }),
    );
  });
  assert.deepEqual(dwell[1], dwell[0]);
  assert.deepEqual(dwell[2], dwell[0]);
  [140, 150].forEach((frame) => {
    const markup = _renderTraversal({
      input: NODE_TRAVERSAL_DEFAULT_INPUT,
      frame,
    });
    assert.equal(_summary(markup), DEFAULT_LABELS.join(" → "));
    assert.deepEqual(_marker(markup), [842, 302]);
  });
});

test("only the traveled prefix carries the route trail", () => {
  const mid = _renderTraversal({
    input: NODE_TRAVERSAL_DEFAULT_INPUT,
    frame: 53,
  });
  const fullFirst = _lineLength(
    _routeStepLine({
      markup: _renderTraversal({
        input: NODE_TRAVERSAL_DEFAULT_INPUT,
        frame: 62,
      }),
      step: 0,
    }),
  );
  const partial = _lineLength(_routeStepLine({ markup: mid, step: 0 }));
  assert.ok(
    partial > 0 && partial < fullFirst,
    `partial ${partial} of ${fullFirst}`,
  );
  [1, 2, 3].forEach((step) => {
    assert.doesNotMatch(
      mid,
      new RegExp(`data-route-step="${step}"`, "u"),
      `future step ${step} is not mounted`,
    );
  });
  for (let frame = 44; frame <= 134; frame += 6) {
    const markup = _renderTraversal({
      input: NODE_TRAVERSAL_DEFAULT_INPUT,
      frame,
    });
    const visited = _visited(markup);
    NODE_TRAVERSAL_DEFAULT_INPUT.route.forEach((nodeIndex, routeIndex) => {
      const dock = [44, 62, 86, 110, 134][routeIndex];
      assert.equal(
        visited[nodeIndex],
        frame >= dock,
        `f${frame} route ${routeIndex}`,
      );
    });
    assert.equal(visited[1], false);
    assert.equal(visited[5], false);
  }
});

test("neutral edges and arrowheads stop at the painted perimeter", () => {
  const markup = _renderTraversal({
    input: NODE_TRAVERSAL_DEFAULT_INPUT,
    frame: 43,
  });
  NODE_TRAVERSAL_DEFAULT_INPUT.edges.forEach(([fromIndex, toIndex]) => {
    const edge = markup.match(
      new RegExp(
        `data-traversal-edge="${fromIndex}-${toIndex}"[\\s\\S]*?\\bd="M(-?[\\d.]+) (-?[\\d.]+) L(-?[\\d.]+) (-?[\\d.]+)"`,
        "u",
      ),
    );
    assert.ok(edge, `edge ${fromIndex}-${toIndex}`);
    const from = NODE_TRAVERSAL_DEFAULT_INPUT.nodes[fromIndex];
    const to = NODE_TRAVERSAL_DEFAULT_INPUT.nodes[toIndex];
    const startGap = Math.hypot(
      Number(edge[1]) - from.x,
      Number(edge[2]) - from.y,
    );
    const endGap = Math.hypot(Number(edge[3]) - to.x, Number(edge[4]) - to.y);
    assert.ok(startGap >= 37.5 && startGap <= 39.5, `start trim ${startGap}`);
    assert.ok(endGap >= 37.5 && endGap <= 39.5, `end trim ${endGap}`);
  });
  assert.equal((markup.match(/data-arrowhead/gu) ?? []).length, 8);
});

test("the schedule keeps minimum travel and dwell and docks the default at fixed frames", () => {
  const schedule = getTraversalScheduleFromRoute({
    nodes: NODE_TRAVERSAL_DEFAULT_INPUT.nodes,
    route: NODE_TRAVERSAL_DEFAULT_INPUT.route,
    trim: 38.5,
  });
  assert.deepEqual(
    schedule.map((hop) => {
      return hop.dockFrame;
    }),
    [62, 86, 110, 134],
  );
  const dense = getTraversalScheduleFromRoute({
    nodes: nodeTraversalDenseInput.nodes,
    route: nodeTraversalDenseInput.route,
    trim: 38.5,
  });
  dense.forEach((hop) => {
    assert.ok(hop.dockFrame - hop.travelStartFrame >= 8, "travel minimum");
  });
  dense.slice(0, -1).forEach((hop, index) => {
    assert.ok(
      dense[index + 1].travelStartFrame - hop.dockFrame >= 3,
      "dwell minimum",
    );
  });
  assert.equal(dense.at(-1)?.dockFrame, 134);
});

test("deferred summary and hold props keep the walk at the held dock", () => {
  const held = renderToStaticMarkup(
    createElement(NodeTraversal, {
      input: NODE_TRAVERSAL_DEFAULT_INPUT,
      frame: 150,
      accent: "#9fefca",
      id: "held",
      routeSummaryMode: "deferred",
      holdFrame: 62,
    }),
  );
  assert.deepEqual(_marker(held), [310, 424]);
  const deferredEarly = renderToStaticMarkup(
    createElement(NodeTraversal, {
      input: NODE_TRAVERSAL_DEFAULT_INPUT,
      frame: 90,
      accent: "#9fefca",
      id: "deferred",
      routeSummaryMode: "deferred",
    }),
  );
  const summaryGroup = deferredEarly.match(
    /data-route-summary="([^"]*)"[^>]*opacity="([^"]+)"/u,
  );
  assert.ok(summaryGroup, "deferred summary group");
  assert.equal(Number(summaryGroup[2]), 0);
  const deferredDone = renderToStaticMarkup(
    createElement(NodeTraversal, {
      input: NODE_TRAVERSAL_DEFAULT_INPUT,
      frame: 150,
      accent: "#9fefca",
      id: "deferred-done",
      routeSummaryMode: "deferred",
    }),
  );
  assert.equal(_summary(deferredDone), DEFAULT_LABELS.join(" → "));
  const doneGroup = deferredDone.match(
    /data-route-summary="([^"]*)"[^>]*opacity="([^"]+)"/u,
  );
  assert.ok(doneGroup, "deferred summary group at completion");
  assert.equal(Number(doneGroup[2]), 1, "deferred summary becomes visible");
});

test("seeks inside one mounted tree match fresh draws", async (context) => {
  const mounted = mountInDom(context);
  const elementAt = (frame: number) => {
    return createElement(StockGraphic, {
      preset: "node-traversal",
      frame,
      input: NODE_TRAVERSAL_DEFAULT_INPUT,
    });
  };
  const frames = [150, 43, 62, 61, 90.5, 134, 44];
  for (const frame of frames) {
    const sought = await mounted.draw(elementAt(frame));
    const fresh = await mounted.drawFresh(elementAt(frame));
    assert.equal(sought, fresh, `seek to f${frame}`);
  }
});
