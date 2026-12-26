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
import { nodeTraversalInputSchema } from "../../../presets/NodeTraversal/NodeTraversal.schema";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { getTraversalScheduleFromRoute } from "../getTraversalScheduleFromRoute";
import { useTraversalWalk } from "../useTraversalWalk";
import type {
  VideoThemePatch,
  VideoThemeSource,
} from "../../../../videoTheme/videoTheme.types";
import type { NodeTraversalInput } from "../../../presets/NodeTraversal/NodeTraversal.schema";
import type { TraversalWalk } from "../useTraversalWalk";

/** Classic with some patches on top. */
function _makeSource(patches: VideoThemePatch[]): VideoThemeSource {
  return VideoThemeSnapshots.toSource({
    snapshot: VideoThemeSnapshots.fromLibrary({
      library: BUILT_IN_VIDEO_THEMES,
      themeId: "classic",
      patches,
    }),
    overrideIds: [],
  });
}

function _renderTraversal({
  input,
  frame,
  patches = [],
}: Readonly<{
  input: NodeTraversalInput;
  frame: number;
  patches?: VideoThemePatch[];
}>): string {
  if (patches.length === 0) {
    return renderToStaticMarkup(
      createElement(StockGraphic, { preset: "node-traversal", frame, input }),
    );
  }
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: _makeSource(patches),
      element: "none",
      children: createElement(StockGraphic, {
        preset: "node-traversal",
        frame,
        input,
      }),
    }),
  );
}

/** What a walk is drawn from on one frame of a patched theme. */
function _getWalk({
  input,
  frame,
  patches,
}: Readonly<{
  input: NodeTraversalInput;
  frame: number;
  patches: VideoThemePatch[];
}>): TraversalWalk {
  const walks: TraversalWalk[] = [];
  function Probe(): null {
    walks.push(useTraversalWalk({ input, frame, accent: "#9fefca", id: "t" }));
    return null;
  }
  renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: _makeSource(patches),
      element: "none",
      children: createElement(Probe),
    }),
  );
  return walks[0];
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

function _routeSteps(markup: string): number[] {
  return [...markup.matchAll(/data-route-step="(\d+)"/gu)].map((match) => {
    return Number(match[1]);
  });
}

const REPEATED_INPUT: NodeTraversalInput = {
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

function _stepsAt(
  options: Readonly<{ input: NodeTraversalInput; frame: number }>,
): number[] {
  return _routeSteps(_renderTraversal(options));
}

test("a hop that has not started is not mounted and paints no trail dot", () => {
  const at = (frame: number) => {
    return _stepsAt({ input: NODE_TRAVERSAL_DEFAULT_INPUT, frame });
  };
  assert.deepEqual(at(26), [], "f26");
  assert.deepEqual(at(43), [], "f43");
  assert.deepEqual(at(44), [], "f44");
  assert.deepEqual(at(45), [0], "f45");
  assert.deepEqual(at(53), [0], "f53");
  assert.deepEqual(at(62), [0], "f62");
  assert.deepEqual(at(86), [0, 1], "f86");
  assert.deepEqual(at(134), [0, 1, 2, 3], "f134");
  assert.deepEqual(
    _stepsAt({ input: nodeTraversalDenseInput, frame: 43 }),
    [],
    "dense f43",
  );
  assert.deepEqual(
    _stepsAt({ input: nodeTraversalDenseInput, frame: 56 }),
    [0],
    "dense f56",
  );
  assert.deepEqual(
    _stepsAt({ input: REPEATED_INPUT, frame: 43 }),
    [],
    "rep f43",
  );
  assert.deepEqual(
    _stepsAt({ input: REPEATED_INPUT, frame: 62 }),
    [0],
    "rep f62",
  );
});

test("a late first hop keeps eight frames of travel and shares what remains", () => {
  const reversedRoute = [6, 5, 4, 3, 2, 1, 0];
  const schedule = getTraversalScheduleFromRoute({
    nodes: nodeTraversalDenseInput.nodes,
    route: reversedRoute,
    trim: 38.5,
    hopReadyFrames: [55, 50, 45, 40, 35, 30],
  });
  assert.equal(schedule[0].readyFrame, 55, "travel waits for the ready frame");
  schedule.forEach((hop) => {
    assert.ok(
      hop.dockFrame - hop.readyFrame >= 8,
      `hop ${hop.hopIndex} travel ${hop.dockFrame - hop.readyFrame}`,
    );
    assert.equal(hop.travelStartFrame, hop.readyFrame, `hop ${hop.hopIndex}`);
  });
  schedule.slice(0, -1).forEach((hop, index) => {
    assert.ok(
      schedule[index + 1].travelStartFrame - hop.dockFrame >= 3,
      `dwell after hop ${hop.hopIndex}`,
    );
  });
  assert.equal(schedule.at(-1)?.dockFrame, 134, "the walk still ends at f134");
  const lateFourHop = getTraversalScheduleFromRoute({
    nodes: NODE_TRAVERSAL_DEFAULT_INPUT.nodes,
    route: NODE_TRAVERSAL_DEFAULT_INPUT.route,
    trim: 38.5,
    hopReadyFrames: [70, 0, 0, 0],
  });
  lateFourHop.forEach((hop) => {
    assert.ok(
      hop.dockFrame - hop.readyFrame >= 8,
      `four-hop ${hop.hopIndex} travel ${hop.dockFrame - hop.readyFrame}`,
    );
  });
  assert.ok(
    (lateFourHop.at(-1)?.dockFrame ?? Infinity) <= 134,
    "four-hop still ends by f134",
  );
});

type MarkerPositions = ReadonlyMap<number, readonly [number, number]>;

function _getMarkerPositions(
  options: Readonly<{ input: NodeTraversalInput; patches: VideoThemePatch[] }>,
): MarkerPositions {
  const positions = new Map<number, readonly [number, number]>();
  for (let frame = 40; frame <= 140; frame += 1) {
    positions.set(frame, _marker(_renderTraversal({ ...options, frame })));
  }
  return positions;
}

type HopObservation = {
  firstMove: number;
  dock: number;
  largestStep: number;
  distance: number;
};

function _getLargestStep(
  options: Readonly<{
    positions: MarkerPositions;
    fromFrame: number;
    dock: number;
  }>,
): number {
  let largest = 0;
  for (let frame = options.fromFrame; frame < options.dock; frame += 1) {
    const [x1, y1] = options.positions.get(frame) ?? [NaN, NaN];
    const [x2, y2] = options.positions.get(frame + 1) ?? [NaN, NaN];
    largest = Math.max(largest, Math.hypot(x2 - x1, y2 - y1));
  }
  return largest;
}

type GetHopObservationOptions = {
  positions: MarkerPositions;
  input: NodeTraversalInput;
  hopIndex: number;
  scanFrom: number;
  row: string;
};

function _getHopObservation(
  options: Readonly<GetHopObservationOptions>,
): HopObservation {
  const { input, hopIndex } = options;
  const from = input.nodes[input.route[hopIndex]];
  const to = input.nodes[input.route[hopIndex + 1]];
  let firstMove: number | undefined;
  let dock: number | undefined;
  for (let frame = options.scanFrom; frame <= 140; frame += 1) {
    const [x, y] = options.positions.get(frame) ?? [NaN, NaN];
    if (firstMove === undefined && (x !== from.x || y !== from.y)) {
      firstMove = frame;
    }
    if (firstMove !== undefined && x === to.x && y === to.y) {
      dock = frame;
      break;
    }
  }
  assert.ok(firstMove !== undefined, `${options.row} hop ${hopIndex} moves`);
  assert.ok(dock !== undefined, `${options.row} hop ${hopIndex} docks`);
  return {
    firstMove,
    dock,
    largestStep: _getLargestStep({
      positions: options.positions,
      fromFrame: Math.max(options.scanFrom, firstMove - 1),
      dock,
    }),
    distance: Math.hypot(to.x - from.x, to.y - from.y),
  };
}

function _assertReversedRow(
  options: Readonly<{
    input: NodeTraversalInput;
    tempo: number;
    staggerScale: number;
  }>,
): void {
  const { input, tempo, staggerScale } = options;
  const row = `tempo ${tempo} stagger ${staggerScale}`;
  const positions = _getMarkerPositions({
    input,
    patches: [
      { other: { video: { semantic: { motion: { tempo, staggerScale } } } } },
    ],
  });
  let scanFrom = 40;
  input.route.slice(0, -1).forEach((_, hopIndex) => {
    const seen = _getHopObservation({
      positions,
      input,
      hopIndex,
      scanFrom,
      row,
    });
    // Eight frames of scheduled travel show as movement on at least seven
    // frame boundaries, wherever the ready frame falls.
    assert.ok(
      seen.dock - seen.firstMove >= 7,
      `${row} hop ${hopIndex}: f${seen.firstMove} to f${seen.dock}`,
    );
    assert.ok(
      seen.largestStep <= seen.distance / 2,
      `${row} hop ${hopIndex} largest step ${seen.largestStep} of ${seen.distance}`,
    );
    scanFrom = seen.dock;
  });
  const last = input.nodes[input.route.at(-1) ?? 0];
  assert.deepEqual(positions.get(140), [last.x, last.y], `${row} settled`);
}

test("the reversed dense walk keeps eight frames of travel per hop at slow staggered tempos", () => {
  const reversed: NodeTraversalInput = {
    nodes: nodeTraversalDenseInput.nodes,
    edges: nodeTraversalDenseInput.edges.map(([from, to]) => {
      return [to, from];
    }),
    route: [6, 5, 4, 3, 2, 1, 0],
    showRouteLabel: true,
  };
  assert.equal(nodeTraversalInputSchema.safeParse(reversed).success, true);
  [0.8, 1].forEach((tempo) => {
    [1, 1.5, 2, 3].forEach((staggerScale) => {
      _assertReversedRow({ input: reversed, tempo, staggerScale });
    });
  });
});

[1, 0].forEach((staggerScale) => {
  test(`a theme without any motion still places every edge and hop in time, stagger ${staggerScale}`, () => {
    const patches: VideoThemePatch[] = [
      {
        other: {
          video: { semantic: { motion: { tempo: 0, staggerScale } } },
        },
      },
    ];
    [0, 60, 150].forEach((frame) => {
      const walk = _getWalk({
        input: NODE_TRAVERSAL_DEFAULT_INPUT,
        frame,
        patches,
      });
      const times = walk.schedule.flatMap(
        ({ travelStartFrame, readyFrame, dockFrame }) => {
          return [travelStartFrame, readyFrame, dockFrame];
        },
      );
      assert.equal(times.length, 12);
      assert.ok(!times.some(Number.isNaN), `f${frame} hops: ${times}`);
      assert.equal(walk.markerOpacity, 0, `f${frame} marker`);
      const markup = _renderTraversal({
        input: NODE_TRAVERSAL_DEFAULT_INPUT,
        frame,
        patches,
      });
      const [, ...edges] = markup.split("data-traversal-edge=");
      assert.equal(edges.length, NODE_TRAVERSAL_DEFAULT_INPUT.edges.length);
      edges.forEach((edge, index) => {
        assert.doesNotMatch(
          edge.slice(0, edge.indexOf("</g>")),
          /NaN/u,
          `f${frame} edge ${index}`,
        );
      });
    });
  });
});
