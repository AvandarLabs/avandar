/** Component Material Return motion easing, tempo, and sketch guards. */

import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_INPUT } from "../presets/ComponentMaterialReturn/ComponentMaterialReturn.fixtures";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ComponentMaterialReturn/ComponentMaterialReturn.schema";

const PRESET = "component-material-return";
const APPLIANCE_DEFAULT: Input = {
  ...DEFAULT_INPUT,
  assemblyShape: "appliance",
};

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
            corner: { scale: "$atomic.multiplier.extreme" },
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

test("component-material-return guards positive and negative travel and reveal overshoot", () => {
  (
    [
      ["travel", "items.0.ordinal", "motion.travel.easing"],
      ["reveal", "quantities.assembled", "motion.reveal.easing"],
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
        APPLIANCE_DEFAULT,
        _patchOvershoot(axis, bezier),
      );
      assert.equal(checked.ok, false);
      assert.ok(
        _hasGeometryIssue(checked, slotId, field) &&
          !_hasGeometryIssue(checked, "copy.disclaimer", field) &&
          !_hasGeometryIssue(checked, "decision.actorLabel", field),
        JSON.stringify(checked.issues),
      );
    });
  });
});

test("component-material-return admits fast tempo and catches slow-tempo hand collision", () => {
  const fastSource = _patchTempo(1.5);
  assert.equal(harness.report(PRESET, APPLIANCE_DEFAULT, fastSource).ok, true);
  assert.doesNotThrow(() => {
    return harness.render(PRESET, APPLIANCE_DEFAULT, fastSource, 150);
  });
  const slowReport = harness.report(
    PRESET,
    APPLIANCE_DEFAULT,
    _patchTempo(0.8),
  );
  assert.equal(slowReport.ok, false);
  assert.ok(
    slowReport.issues.some((issue) => {
      return (
        issue.slotId === "items.3.ordinal" && issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(slowReport.issues),
  );
});

test("component-material-return attributes sketch.box and sketch.shape differentially", () => {
  const roughBox = harness.report(
    PRESET,
    APPLIANCE_DEFAULT,
    _patchSketch("box"),
  );
  assert.ok(
    _hasGeometryIssue(roughBox, "quantities.assembled", "sketch.box") &&
      !_hasGeometryIssue(roughBox, "decision.actorLabel", "sketch.box") &&
      !_hasGeometryIssue(roughBox, "copy.disclaimer", "sketch.box"),
    JSON.stringify(roughBox.issues),
  );
  const roughShape = harness.report(
    PRESET,
    APPLIANCE_DEFAULT,
    _patchSketch("shape"),
  );
  assert.ok(
    _hasGeometryIssue(roughShape, "quantities.returned", "sketch.shape") &&
      !_hasGeometryIssue(roughShape, "decision.actorLabel", "sketch.shape") &&
      !_hasGeometryIssue(roughShape, "copy.disclaimer", "sketch.shape"),
    JSON.stringify(roughShape.issues),
  );
});

test("component-material-return admits extreme Classic overrides without rejection", () => {
  const classicExtreme = _createClassicExtreme();
  assert.equal(harness.report(PRESET, DEFAULT_INPUT, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return harness.render(PRESET, DEFAULT_INPUT, classicExtreme, 150);
  });
});
