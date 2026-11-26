/** School Cost Satchel motion easing, tempo, stagger, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { HandoverConvoyPracticeSatchelFixtures as Helpers } from "./HandoverConvoyPracticeSatchelFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/SchoolCostSatchel/SchoolCostSatchel.schema";

const BASE_INPUT: Input = {
  expenses: [
    { id: "book", label: "sum", object: "book", amount: 3 },
    { id: "fare", label: "van", object: "ticket", amount: 2 },
    { id: "clothing", label: "axe", object: "clothing", amount: 1 },
  ],
  periodLabel: "one term",
  unitLabel: "example credits",
  sceneLabels: {
    learner: "learner a",
    school: "example school",
    total: "listed cost",
  },
  showExpenseShares: true,
  unpackOrder: "input-order",
  caption: "example costs, not an affordability test",
};

function _patchOvershoot(
  kind: "entrance" | "travel" | "reveal" | "exit",
): VideoThemeSource {
  return Helpers.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.3, 2, 0.6, 2] } },
          semantic: {
            motion: {
              easingProfile: "authored",
              [kind]: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

function _patchTempoStagger(
  tempo: number,
  staggerScale: number,
): VideoThemeSource {
  return Helpers.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            tempo: { selected: tempo },
            multiplier: { selectedStagger: staggerScale },
          },
          semantic: {
            motion: {
              tempo: "$atomic.tempo.selected",
              staggerScale: "$atomic.multiplier.selectedStagger",
            },
          },
        },
      },
    },
  });
}

function _patchRoughSketch(kind: "box" | "shape"): VideoThemeSource {
  return Helpers.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
      },
    },
  });
}

function _createClassicExtremeTheme(): VideoThemeSource {
  return Helpers.patchTheme({
    font: "arial",
    patch: {
      other: {
        video: {
          atomic: {
            tempo: { slow: 0.8 },
            easing: { overshoot: [0.3, -1, 0.6, 2] },
          },
          semantic: {
            sketch: {
              box: "$sketch.profile.rough",
              shape: "$sketch.profile.rough",
            },
            motion: {
              easingProfile: "authored",
              tempo: "$atomic.tempo.slow",
              entrance: { easing: "$atomic.easing.overshoot" },
              travel: { easing: "$atomic.easing.overshoot" },
              reveal: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("school-cost-satchel guards entrance, travel, and reveal overshoot", () => {
  (["entrance", "travel", "reveal"] as const).forEach((kind) => {
    const report = Helpers.report(
      "school-cost-satchel",
      BASE_INPUT,
      _patchOvershoot(kind),
    );
    assert.equal(report.ok, false, `${kind} overshoot must fail`);
    assert.ok(
      report.issues.some((issue) => {
        return issue.reason === "unsupported-geometry";
      }),
    );
  });
});

test("school-cost-satchel admits unused exit overshoot and tempo/stagger", () => {
  assert.equal(
    Helpers.report("school-cost-satchel", BASE_INPUT, _patchOvershoot("exit"))
      .ok,
    true,
  );
  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
  ].forEach(({ tempo, staggerScale }) => {
    const source = _patchTempoStagger(tempo, staggerScale);
    const report = Helpers.report("school-cost-satchel", BASE_INPUT, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
  });
});

test("school-cost-satchel localizes rough sketch.box and guards sketch.shape", () => {
  const boxReport = Helpers.report(
    "school-cost-satchel",
    BASE_INPUT,
    _patchRoughSketch("box"),
  );
  assert.equal(boxReport.ok, false);
  const boxFailedIds = boxReport.issues.map((issue) => {
    return issue.slotId;
  });
  assert.deepEqual(boxFailedIds, ["periodLabel", "sceneLabels.learner"]);
  const shapeReport = Helpers.report(
    "school-cost-satchel",
    BASE_INPUT,
    _patchRoughSketch("shape"),
  );
  assert.equal(shapeReport.ok, false);
  assert.equal(shapeReport.issues.length, 16);
  const unshieldedTotal = Helpers.report(
    "school-cost-satchel",
    {
      ...BASE_INPUT,
      sceneLabels: { ...BASE_INPUT.sceneLabels, learner: "   " },
    },
    _patchRoughSketch("box"),
  );
  assert.ok(
    unshieldedTotal.issues.some((issue) => {
      return (
        issue.slotId === "sceneLabels.total" &&
        issue.reason === "unsupported-geometry" &&
        issue.field === "sketch.box"
      );
    }),
    JSON.stringify(unshieldedTotal.issues),
  );
});

test("school-cost-satchel admits Classic extremes and clamps extreme curated bounds", () => {
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(
    Helpers.report("school-cost-satchel", BASE_INPUT, classicExtreme).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return Helpers.render(
      "school-cost-satchel",
      BASE_INPUT,
      classicExtreme,
      150,
    );
  });
  const extreme = Helpers.report(
    "school-cost-satchel",
    BASE_INPUT,
    Helpers.extremeTheme(),
  );
  assert.ok(
    extreme.issues.every((issue) => {
      return issue.reason !== "invalid-input";
    }),
    JSON.stringify(extreme.issues),
  );
});
