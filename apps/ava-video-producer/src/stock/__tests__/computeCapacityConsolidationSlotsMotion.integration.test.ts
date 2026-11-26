/** Compute Capacity Consolidation motion easing, tempo, and sketch guards. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ComputeCapacityConsolidation/ComputeCapacityConsolidation.fixtures";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ComputeCapacityConsolidation/ComputeCapacityConsolidation.schema";

const PRESET = "compute-capacity-consolidation";
const SWAP_INPUT: Input = fixtures[4].input;
const UNCHANGED_INPUT: Input = fixtures[5].input;

function _hasGeometryIssue(
  report: TextFitReport,
  slotId: string,
  field: string,
): boolean {
  return report.issues.some((issue) => {
    return (
      issue.slotId === slotId &&
      issue.reason === "unsupported-geometry" &&
      issue.field === field
    );
  });
}

function _patchOvershoot(
  axis: "travel" | "reveal",
  bezier: readonly [number, number, number, number],
): VideoThemeSource {
  return harness.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [...bezier] } },
          semantic: {
            motion: {
              easingProfile: "authored",
              [axis]: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

function _patchTempo(tempo: number): VideoThemeSource {
  return harness.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { tempo: { selected: tempo } },
          semantic: { motion: { tempo: "$atomic.tempo.selected" } },
        },
      },
    },
  });
}

function _patchSketch(kind: "box" | "shape"): VideoThemeSource {
  return harness.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
      },
    },
  });
}

function _createClassicExtreme(): VideoThemeSource {
  return harness.patchTheme({
    font: "arial",
    patch: {
      other: {
        video: {
          atomic: {
            tempo: { slow: 0.8 },
            multiplier: { extreme: 3 },
            easing: { overshoot: [0.3, -1, 0.6, 2] },
          },
          semantic: {
            sketch: {
              box: "$sketch.profile.rough",
              shape: "$sketch.profile.rough",
            },
            stroke: { scale: "$atomic.multiplier.extreme" },
            motion: {
              easingProfile: "authored",
              tempo: "$atomic.tempo.slow",
              travel: { easing: "$atomic.easing.overshoot" },
              reveal: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("compute-capacity-consolidation guards positive and negative travel and reveal overshoot while admitting tempo", () => {
  (
    [
      ["travel", "hosts.0.capacity", "motion.travel.easing"],
      ["reveal", "summary.occupied", "motion.reveal.easing"],
    ] as const
  ).forEach(([axis, slotId, field]) => {
    (
      [
        [0.3, 2, 0.6, 2],
        [0.3, -1, 0.6, -1],
      ] as const
    ).forEach((bezier) => {
      const checked = harness.report(
        PRESET,
        SWAP_INPUT,
        _patchOvershoot(axis, bezier),
      );
      assert.equal(checked.ok, false);
      assert.ok(
        _hasGeometryIssue(checked, slotId, field) &&
          !_hasGeometryIssue(checked, "copy.disclaimer", field),
        JSON.stringify(checked.issues),
      );
    });
  });
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(harness.report(PRESET, SWAP_INPUT, source).ok, true);
    assert.doesNotThrow(() => {
      return harness.render(PRESET, SWAP_INPUT, source, 150);
    });
  });
});

test("compute-capacity-consolidation attributes sketch.box and sketch.shape differentially", () => {
  const roughBox = harness.report(PRESET, SWAP_INPUT, _patchSketch("box"));
  assert.ok(
    _hasGeometryIssue(roughBox, "hosts.0.capacity", "sketch.box") &&
      !_hasGeometryIssue(roughBox, "windowLabel", "sketch.box") &&
      !_hasGeometryIssue(roughBox, "jobs.0.label", "sketch.box") &&
      !_hasGeometryIssue(roughBox, "copy.disclaimer", "sketch.box"),
    JSON.stringify(roughBox.issues),
  );
  const roughShape = _patchSketch("shape");
  const withGuides = harness.report(PRESET, SWAP_INPUT, roughShape);
  assert.ok(
    _hasGeometryIssue(withGuides, "hosts.0.capacity", "sketch.shape") &&
      !_hasGeometryIssue(withGuides, "windowLabel", "sketch.shape"),
    JSON.stringify(withGuides.issues),
  );
  assert.equal(harness.report(PRESET, UNCHANGED_INPUT, roughShape).ok, true);
});

test("compute-capacity-consolidation admits extreme Classic overrides without rejection", () => {
  const classicExtreme = _createClassicExtreme();
  assert.equal(harness.report(PRESET, DEFAULT_INPUT, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return harness.render(PRESET, DEFAULT_INPUT, classicExtreme, 150);
  });
});
