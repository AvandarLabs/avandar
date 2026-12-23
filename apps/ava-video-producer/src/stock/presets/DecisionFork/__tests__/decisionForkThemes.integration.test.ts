import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import {
  DECISION_FORK_DEFAULT_INPUT,
  DECISION_FORK_DENSE_INPUT,
} from "../DecisionFork.fixtures";
import type { VideoThemePatch } from "../../../../videoTheme/videoTheme.types";

function _markerPosition(markup: string): number[] {
  const marker = markup.match(
    /data-marker-branch="[^"]+"[^>]*><circle cx="([^"]+)" cy="([^"]+)"/,
  );
  assert.ok(marker, "The single scenario marker must be present");
  return [Number(marker[1]), Number(marker[2])];
}

function _renderForkFrame({
  input,
  frame,
  patches = [],
}: Readonly<{
  input: typeof DECISION_FORK_DEFAULT_INPUT;
  frame: number;
  patches?: VideoThemePatch[];
}>): string {
  if (patches.length === 0) {
    return renderToStaticMarkup(
      createElement(StockGraphic, { preset: "decision-fork", frame, input }),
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
        preset: "decision-fork",
        frame,
        input,
      }),
    }),
  );
}

function _openingPaint(markup: string): string {
  // The disclosure label is invisible through the opening; its column is
  // disclosure geometry, not opening paint, so its x is normalized.
  return markup
    .replaceAll(/data-selected="(?:true|false)"/gu, 'data-selected="x"')
    .replaceAll(/data-marker-branch="[^"]+"/gu, 'data-marker-branch="x"')
    .replaceAll(/<text x="[^"]+" y="557"/gu, '<text x="0" y="557"');
}

function _gateMarkup({
  markup,
  branchId,
}: Readonly<{ markup: string; branchId: string }>): string {
  const gate = markup.match(
    new RegExp(
      `<g opacity="([^"]+)"[^>]*data-closed-gate="${branchId}"[^>]*>([^<]*(?:<path[^>]*/>|<path[^>]*></path>)[^<]*)</g>`,
      "u",
    ),
  );
  assert.ok(gate, `closed gate hook for ${branchId}`);
  return gate[0];
}

function _gateOpacity({
  markup,
  branchId,
}: Readonly<{ markup: string; branchId: string }>): number {
  const gate = _gateMarkup({ markup, branchId }).match(/<g opacity="([^"]+)"/u);
  assert.ok(gate);
  return Number(gate[1]);
}

function _pathPoints(d: string): Array<[number, number]> {
  const numbers = [...d.matchAll(/-?\d+(?:\.\d+)?/gu)].map((match) => {
    return Number(match[0]);
  });
  return numbers.flatMap((value, index) => {
    return index % 2 === 0
      ? [[value, numbers[index + 1]] as [number, number]]
      : [];
  });
}

function _tracePath(markup: string): string {
  const trace = markup.match(
    /data-route-trace="selected"[\s\S]*?\bd="([^"]+)"/u,
  );
  assert.ok(trace, "selected route trace hook");
  return trace[1];
}

function _pathLength(d: string): number {
  const points = _pathPoints(d);
  return points.slice(1).reduce((total, point, index) => {
    const previous = points[index];
    return total + Math.hypot(point[0] - previous[0], point[1] - previous[1]);
  }, 0);
}

const _FORK_THEME_ROWS: Array<{ name: string; patches: VideoThemePatch[] }> = [
  {
    name: "heavy lines",
    patches: [{ other: { video: { semantic: { stroke: { scale: 3 } } } } }],
  },
  {
    name: "rough",
    patches: [
      {
        other: {
          video: {
            semantic: {
              sketch: {
                shape: "$sketch.profile.rough",
                box: "$sketch.profile.rough",
              },
            },
          },
        },
      },
    ],
  },
  {
    name: "rough wildest",
    patches: [
      {
        other: {
          video: {
            semantic: {
              stroke: { scale: 3 },
              sketch: {
                shape: { roughness: 3, bowing: 10, seed: 5, randomness: 10 },
                box: { roughness: 3, bowing: 10, seed: 5, randomness: 10 },
              },
            },
          },
        },
      },
    ],
  },
  {
    name: "choice 36",
    patches: [
      {
        other: {
          video: {
            semantic: { text: { graphic: { choice: { size: "36px" } } } },
          },
        },
      },
    ],
  },
  {
    name: "choice 96",
    patches: [
      {
        other: {
          video: {
            semantic: { text: { graphic: { choice: { size: "96px" } } } },
          },
        },
      },
    ],
  },
  {
    name: "line height 3.5",
    patches: [
      {
        other: {
          video: {
            semantic: {
              text: {
                graphic: {
                  choice: { lineHeight: 3.5 },
                  secondary: { lineHeight: 3.5 },
                  question: { lineHeight: 3.5 },
                },
              },
            },
          },
        },
      },
    ],
  },
  {
    name: "tempo 0.8",
    patches: [{ other: { video: { semantic: { motion: { tempo: 0.8 } } } } }],
  },
  {
    name: "tempo 1.5 stagger 3",
    patches: [
      {
        other: {
          video: { semantic: { motion: { tempo: 1.5, staggerScale: 3 } } },
        },
      },
    ],
  },
  {
    name: "stagger 0",
    patches: [
      { other: { video: { semantic: { motion: { staggerScale: 0 } } } } },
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
            semantic: { motion: { travel: { easing: [0.34, 1.56, 0.64, 1] } } },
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
];

test("theme extremes keep gate, dwell, contact and hold frames", () => {
  _FORK_THEME_ROWS.forEach(({ name, patches }) => {
    const render = (frame: number) => {
      return _renderForkFrame({
        input: DECISION_FORK_DEFAULT_INPUT,
        frame,
        patches,
      });
    };
    assert.deepEqual(_markerPosition(render(72)), [480, 235], name);
    assert.equal(
      _gateOpacity({ markup: render(72), branchId: "rough" }),
      1,
      name,
    );
    assert.deepEqual(
      _markerPosition(render(93)),
      _markerPosition(render(88)),
      name,
    );
    const [cx, cy] = _markerPosition(render(112));
    assert.equal(cx, 480, name);
    assert.ok(cy >= 390 && cy < 408, `${name} port ${cy}`);
    assert.deepEqual(
      _markerPosition(render(150)),
      _markerPosition(render(140)),
      name,
    );
    assert.doesNotMatch(render(90), /NaN|Infinity/u);
  });
});

test("travel never runs backward on quarter frames with a doubling-back curve", () => {
  const patches: VideoThemePatch[] = [
    {
      other: {
        video: {
          semantic: { motion: { travel: { easing: [0.25, 2, 0.75, -1] } } },
        },
      },
    },
  ];
  let previous = -1;
  for (let frame = 72.25; frame <= 112; frame += 0.25) {
    const length = _pathLength(
      _tracePath(
        _renderForkFrame({
          input: DECISION_FORK_DEFAULT_INPUT,
          frame,
          patches,
        }),
      ),
    );
    assert.ok(length >= previous - 1e-9, `f${frame}: ${previous} to ${length}`);
    previous = length;
  }
});
