/** Practice To Work Sample motion easing, tempo, and sketch attribution. */

import assert from "node:assert/strict";
import test from "node:test";
import { propNotEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { HandoverConvoyPracticeSatchelFixtures as fixtures } from "./HandoverConvoyPracticeSatchelFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "practice-to-work-sample";

function _hasUnsupportedGeometry(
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

function _patchOvershoot(kind: "travel" | "reveal"): VideoThemeSource {
  return fixtures.patchTheme({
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

function _patchTempo(tempo: number): VideoThemeSource {
  return fixtures.patchTheme({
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

function _patchRoughSketch(kind: "box" | "shape"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
      },
    },
  });
}

function _createClassicExtremeTheme(): VideoThemeSource {
  return fixtures.patchTheme({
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
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("practice to work sample guards travel easing, ignores unused reveal easing, and admits tempo scaling", () => {
  const cardInput = stockContracts[preset].fixtures[1].input;
  const travelReport = fixtures.report(
    preset,
    cardInput,
    _patchOvershoot("travel"),
  );
  assert.equal(travelReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      travelReport,
      "learnerLabel",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "measurements.application",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );
  assert.equal(
    fixtures.report(preset, cardInput, _patchOvershoot("reveal")).ok,
    true,
  );
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, cardInput, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 40, 68, 100, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, cardInput, source, frame);
      });
    });
  });
});

test("practice to work sample attributes rough box and rough shape honestly while admitting Classic extremes", () => {
  const cardInput = stockContracts[preset].fixtures[1].input;
  const roughBox = fixtures.report(preset, cardInput, _patchRoughSketch("box"));
  assert.ok(
    _hasUnsupportedGeometry(roughBox, "measurements.practice", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "learnerLabel", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBox, "task.instruction", "sketch.box"),
    JSON.stringify(roughBox.issues),
  );
  const roughShape = fixtures.report(
    preset,
    cardInput,
    _patchRoughSketch("shape"),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughShape,
      "measurements.practice",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShape,
        "workpieces.applicationLabel",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(roughShape, "caption", "sketch.shape"),
    JSON.stringify(roughShape.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, cardInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, cardInput, classicExtreme, 150);
  });
  const extreme = fixtures.report(preset, cardInput, fixtures.extremeTheme());
  assert.ok(
    extreme.issues.every(propNotEq("reason", "invalid-input")),
    JSON.stringify(extreme.issues),
  );
});

test("practice to work sample attributes rough box, shape, and motion when intervening labels are whitespace", () => {
  const base = stockContracts[preset].fixtures[1].input;
  const unshielded = {
    ...base,
    settingLabels: { practice: "   ", application: "   " },
    learnerLabel: "   ",
    workpieces: {
      ...base.workpieces,
      practiceLabel: "   ",
      applicationLabel: "   ",
    },
  };
  const roughBox = fixtures.report(
    preset,
    unshielded,
    _patchRoughSketch("box"),
  );
  const roughShape = fixtures.report(
    preset,
    unshielded,
    _patchRoughSketch("shape"),
  );
  const travel = fixtures.report(preset, unshielded, _patchOvershoot("travel"));
  assert.ok(
    _hasUnsupportedGeometry(roughBox, "task.instruction", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "caption", "sketch.box") &&
      _hasUnsupportedGeometry(roughShape, "task.instruction", "sketch.shape") &&
      _hasUnsupportedGeometry(roughShape, "caption", "sketch.shape") &&
      _hasUnsupportedGeometry(
        travel,
        "task.instruction",
        "motion.travel.easing",
      ) &&
      _hasUnsupportedGeometry(travel, "caption", "motion.travel.easing"),
    JSON.stringify([roughBox.issues, roughShape.issues, travel.issues]),
  );
});
