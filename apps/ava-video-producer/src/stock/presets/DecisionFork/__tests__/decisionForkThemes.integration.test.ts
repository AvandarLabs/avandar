import assert from "node:assert/strict";
import test from "node:test";
import {
  DECISION_FORK_DEFAULT_INPUT,
  DECISION_FORK_DENSE_INPUT,
} from "../DecisionFork.fixtures";
import { GATE_Y } from "../DecisionRoute/DecisionRoute";
import {
  getBranchChunkFromMarkup,
  getGateOpacityFromMarkup,
  getMarkerPositionFromMarkup,
  getOutcomeAccentOpacityFromChunk,
  getPathLengthFromD,
  getSelectionLabelOpacityFromMarkup,
  getTracePathFromMarkup,
  renderForkFrame,
} from "./forkMarkupHelpers";
import type { VideoThemePatch } from "../../../../videoTheme/videoTheme.types";

function _travelPatch(easing: number[]): VideoThemePatch {
  return {
    other: { video: { semantic: { motion: { travel: { easing } } } } },
  };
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
    name: "rough bowed",
    patches: [
      {
        other: {
          video: {
            semantic: {
              sketch: {
                shape: { roughness: 3, bowing: 2.5, seed: 5, randomness: 10 },
                box: { roughness: 3, bowing: 2.5, seed: 5, randomness: 10 },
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
  { name: "travel runs back", patches: [_travelPatch([0.25, 2, 0.75, -1])] },
  { name: "travel overshoots", patches: [_travelPatch([0.34, 1.56, 0.64, 1])] },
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
      return renderForkFrame({
        input: DECISION_FORK_DEFAULT_INPUT,
        frame,
        patches,
      });
    };
    assert.deepEqual(getMarkerPositionFromMarkup(render(72)), [480, 235], name);
    assert.equal(
      getGateOpacityFromMarkup({ markup: render(72), branchId: "rough" }),
      1,
      name,
    );
    assert.deepEqual(
      getMarkerPositionFromMarkup(render(93)),
      getMarkerPositionFromMarkup(render(88)),
      name,
    );
    assert.equal(getMarkerPositionFromMarkup(render(112))[0], 480, name);
    assert.deepEqual(
      getMarkerPositionFromMarkup(render(150)),
      getMarkerPositionFromMarkup(render(140)),
      name,
    );
    assert.ok(
      getMarkerPositionFromMarkup(render(150))[1] >= GATE_Y,
      `${name} port at or below the gate line`,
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
    const length = getPathLengthFromD(
      getTracePathFromMarkup(
        renderForkFrame({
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

test("reveal fade lengths follow the sheet and chip tokens inside their cue windows", () => {
  const fast: VideoThemePatch[] = [
    { other: { video: { semantic: { motion: { chip: 2, sheet: 2 } } } } },
  ];
  const branchIds = DECISION_FORK_DEFAULT_INPUT.branches.map((branch) => {
    return branch.id;
  });
  const classicGate66 = getGateOpacityFromMarkup({
    markup: renderForkFrame({ input: DECISION_FORK_DEFAULT_INPUT, frame: 66 }),
    branchId: "rough",
  });
  assert.ok(classicGate66 < 1, `classic gate still closing: ${classicGate66}`);
  assert.equal(
    getGateOpacityFromMarkup({
      markup: renderForkFrame({
        input: DECISION_FORK_DEFAULT_INPUT,
        frame: 66,
        patches: fast,
      }),
      branchId: "rough",
    }),
    1,
    "sheet at 2 closes the gate by f66",
  );
  assert.equal(
    getGateOpacityFromMarkup({
      markup: renderForkFrame({
        input: DECISION_FORK_DEFAULT_INPUT,
        frame: 72,
        patches: fast,
      }),
      branchId: "rough",
    }),
    1,
    "the gate still lands by f72",
  );
  const accentAt115 = getOutcomeAccentOpacityFromChunk(
    getBranchChunkFromMarkup({
      markup: renderForkFrame({
        input: DECISION_FORK_DEFAULT_INPUT,
        frame: 115,
        patches: fast,
      }),
      branchId: "ready",
      branchIds,
    }),
  );
  assert.equal(accentAt115, 1, "sheet at 2 settles the accent by f115");
  assert.equal(
    getSelectionLabelOpacityFromMarkup(
      renderForkFrame({
        input: DECISION_FORK_DEFAULT_INPUT,
        frame: 115,
        patches: fast,
      }),
    ),
    1,
    "chip at 2 settles the label by f115",
  );
  assert.ok(
    getSelectionLabelOpacityFromMarkup(
      renderForkFrame({ input: DECISION_FORK_DEFAULT_INPUT, frame: 115 }),
    ) < 1,
    "classic chip is still rising at f115",
  );
  assert.equal(
    getSelectionLabelOpacityFromMarkup(
      renderForkFrame({
        input: DECISION_FORK_DEFAULT_INPUT,
        frame: 112,
        patches: fast,
      }),
    ),
    0,
    "no token moves disclosure before f113",
  );
});

test("marker clearance to condition text holds on theme rows and quarter frames", async () => {
  const { getDrawnStockPaintFromMarkup } =
    await import("../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup");
  const rows = _FORK_THEME_ROWS.filter(({ name }) => {
    return (
      name === "heavy lines" ||
      name === "rough" ||
      name === "rough wildest" ||
      name === "tempo 0.8" ||
      name === "tempo 1.5 stagger 3"
    );
  });
  const inputs = [DECISION_FORK_DEFAULT_INPUT, DECISION_FORK_DENSE_INPUT];
  rows.forEach(({ name, patches }) => {
    inputs.forEach((input) => {
      for (let frame = 73; frame <= 112; frame += 3.25) {
        const markup = renderForkFrame({ input, frame, patches });
        const [mx, my] = getMarkerPositionFromMarkup(markup);
        if (frame === 112) {
          assert.ok(
            my >= GATE_Y - 1e-9,
            `${name} ${input.branches.length} branches port ${my}`,
          );
        }
        const paint = getDrawnStockPaintFromMarkup(markup);
        input.branches.forEach((branch) => {
          paint.texts
            .filter((item) => {
              return item.ariaLabel === branch.condition;
            })
            .forEach((text) => {
              const dx = Math.max(text.left - mx, 0, mx - text.right);
              const dy = Math.max(text.top - my, 0, my - text.bottom);
              assert.ok(
                Math.hypot(dx, dy) - 13 >= 10,
                `${name} ${input.branches.length} branches f${frame} "${branch.condition}"`,
              );
            });
        });
      }
    });
  });
});
